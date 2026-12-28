import * as __orgchartLeafer from 'leafer-ui'; import '@leafer-in/viewport';
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/core/Elements.ts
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
  const nodeData = getState(nodeElement, "sourceData");
  const containers = (nodeElement?.parentElement ? childrenOf(nodeElement.parentElement) : []).filter(function(element) {
    return element.classList.contains("nodes");
  });
  const ownedContainer = containers.find(function(container) {
    return nodeData && getState(container, "parentData") === nodeData;
  });
  if (ownedContainer) {
    return ownedContainer;
  }
  if (containers.some(function(container) {
    return !!getState(container, "parentData");
  })) {
    return null;
  }
  const nextElement = nodeElement.nextElementSibling;
  if (nextElement && nextElement.classList.contains("nodes")) {
    return nextElement;
  }
  if (nodeElement.parentElement && nodeElement.parentElement.classList.contains("hierarchy")) {
    return childrenOf(nodeElement.parentElement).find(function(element) {
      return element.classList.contains("nodes");
    }) || null;
  }
  return null;
}
function getChildControlNode(nodeElement) {
  const familyElement = nodeElement.parentElement;
  if (getChildNodesContainer(nodeElement) || !familyElement || !familyElement.classList.contains("couple")) {
    return nodeElement;
  }
  const containers = childrenOf(familyElement).filter(function(element) {
    return element.classList.contains("nodes");
  });
  if (containers.length !== 1) {
    return nodeElement;
  }
  const parentData = getState(containers[0], "parentData");
  return childrenOf(familyElement).filter(isHtmlElement).find(function(element) {
    return element.classList.contains("node") && getState(element, "sourceData") === parentData;
  }) || nodeElement;
}
function isListDatasource(data) {
  return isNode(data) && isElementNode(data) && data.tagName === "UL";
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
    preventDefault: function() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented: function() {
      return this.defaultPrevented;
    }
  };
}
function normalizeSelector(selector) {
  if (!selector) {
    return selector;
  }
  return selector.replace(/:not\("([^"]+)"\)/g, ":not($1)");
}
function parseSelector(selector) {
  const normalizedSelector = normalizeSelector(selector || "*");
  const meta = {
    selector: normalizedSelector,
    first: false,
    last: false,
    gt: null,
    hidden: false,
    visible: false
  };
  meta.selector = meta.selector.replace(/:first(?![\w-])/g, function() {
    meta.first = true;
    return "";
  });
  meta.selector = meta.selector.replace(/:last(?![\w-])/g, function() {
    meta.last = true;
    return "";
  });
  meta.selector = meta.selector.replace(/:gt\((\d+)\)/g, function(_, index) {
    meta.gt = Number(index);
    return "";
  });
  meta.selector = meta.selector.replace(/:hidden\b/g, function() {
    meta.hidden = true;
    return "";
  });
  meta.selector = meta.selector.replace(/:visible\b/g, function() {
    meta.visible = true;
    return "";
  });
  meta.selector = meta.selector.trim() || "*";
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
    if (cached !== void 0) {
      visible = cached;
      break;
    }
    visited.push(currentElement);
    const style = getWindow().getComputedStyle(currentElement);
    if (currentElement.classList.contains("hidden") || style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || style.opacity === "0") {
      visible = false;
      break;
    }
    currentElement = currentElement.parentElement;
  }
  if (cache) {
    visited.forEach(function(ancestor) {
      cache.set(ancestor, visible);
    });
  }
  return visible;
}
function matchesSelector(element, selector) {
  if (!selector || selector === "*") {
    return true;
  }
  if (!element || element.nodeType !== 1) {
    return false;
  }
  try {
    return element.matches(selector);
  } catch (error) {
    return false;
  }
}
function filterBySelector(elements, selector) {
  const meta = parseSelector(selector);
  let filtered = elements.filter((element) => matchesSelector(element, meta.selector));
  if (meta.hidden) {
    const cache = /* @__PURE__ */ new WeakMap();
    filtered = filtered.filter((element) => !isVisibleElement(element, cache));
  }
  if (meta.visible) {
    const cache = /* @__PURE__ */ new WeakMap();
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
function createNodesFromHtml(html2) {
  const template = getDocument().createElement("template");
  template.innerHTML = html2.trim();
  return Array.from(template.content.childNodes);
}
function renderFieldText(field, value) {
  let text = fieldTexts.get(field);
  if (!text || !field.contains(text)) {
    text = Array.from(field.childNodes).find((part) => part.nodeType === 3) || field.appendChild(field.ownerDocument.createTextNode(""));
    fieldTexts.set(field, text);
  }
  text.data = String(value ?? "");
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
  return void 0;
}
function getDatasetSnapshot(element) {
  return element.dataset ? Object.assign({}, element.dataset) : {};
}
function normalizeInput(input, context) {
  if (input === null || input === void 0) {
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
  if (typeof input === "string") {
    if (isHtmlString(input)) {
      return createNodesFromHtml(input);
    }
    const currentDocument = getDocument();
    const selector = input;
    const select = function(parent) {
      try {
        return findAll(parent, selector);
      } catch (error) {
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
  const type = typeof eventLike === "string" ? eventLike : eventLike.type;
  const event = new (getWindow()).CustomEvent(type, {
    bubbles: true,
    cancelable: true,
    detail: extraData
  });
  return Object.assign(event, { originalEvent: event, data: extraData, delegateTarget: null });
}
function waitForTransition(element, callback) {
  const chart = element.closest(".orgchart");
  let pending2 = chart ? getState(chart, "pendingTransitions") : null;
  if (chart && !pending2) {
    pending2 = /* @__PURE__ */ new Set();
    setState(chart, "pendingTransitions", pending2);
  }
  const style = getWindow().getComputedStyle(element);
  const durations = (style.transitionDuration || "0.3s").split(",");
  const delays = (style.transitionDelay || "0s").split(",");
  const milliseconds = function(value) {
    return parseFloat(value) * (value.trim().endsWith("ms") ? 1 : 1e3) || 0;
  };
  const duration = Math.max.apply(Math, durations.map(function(value, index) {
    return milliseconds(value) + milliseconds(delays[index % delays.length]);
  }));
  let timer;
  let finished = false;
  const cancel = function() {
    finished = true;
    getWindow().clearTimeout(timer);
    element.removeEventListener("transitionend", finish);
    element.removeEventListener("transitioncancel", finish);
    if (pending2) {
      pending2.delete(cancel);
    }
  };
  cancel.element = element;
  const finish = function(event) {
    if (finished || event && (event.target !== element || event.propertyName && !["transform", "opacity"].includes(event.propertyName))) {
      return;
    }
    cancel();
    callback(event || { target: element });
  };
  if (pending2) {
    pending2.add(cancel);
  }
  element.addEventListener("transitionend", finish);
  element.addEventListener("transitioncancel", finish);
  if (duration > 0) {
    timer = getWindow().setTimeout(function() {
      finish();
    }, duration + 50);
  } else {
    Promise.resolve().then(function() {
      finish();
    });
  }
}
var elementDataStore, templateParts, fieldTexts, window, document, getWindow, getDocument, isNode, isElementNode, isHtmlElement, isStyledElement, isNodeList, isHtmlString, unique;
var init_Elements = __esm({
  "src/core/Elements.ts"() {
    "use strict";
    elementDataStore = /* @__PURE__ */ new WeakMap();
    templateParts = /* @__PURE__ */ new WeakMap();
    fieldTexts = /* @__PURE__ */ new WeakMap();
    window = globalThis.window;
    document = globalThis.document;
    getWindow = () => typeof globalThis !== "undefined" && globalThis.window ? globalThis.window : window;
    getDocument = () => {
      const currentWindow = getWindow();
      return currentWindow && currentWindow.document ? currentWindow.document : typeof globalThis !== "undefined" && globalThis.document ? globalThis.document : document;
    };
    isNode = (value) => !!value && typeof value === "object" && "nodeType" in value && typeof value.nodeType === "number";
    isElementNode = (value) => !!value && "nodeType" in value && value.nodeType === 1;
    isHtmlElement = (value) => isElementNode(value) && value.namespaceURI === "http://www.w3.org/1999/xhtml";
    isStyledElement = (element) => "style" in element;
    isNodeList = (value) => !!value && typeof value === "object" && "length" in value && typeof value.length === "number" && !isNode(value);
    isHtmlString = (value) => typeof value === "string" && value.trim().startsWith("<") && value.trim().endsWith(">");
    unique = (elements) => Array.from(new Set(elements.filter(Boolean)));
  }
});

// src/models/TreeData.ts
function isFamilySource(rows) {
  return Array.isArray(rows[0]);
}
function childrenOfNode(node) {
  const children2 = node.children ?? [];
  if (isFamilySource(children2)) throw new TypeError("Expected a single tree, not family rows");
  return children2;
}
function familyRows(data, level = 1, parentId, key = "id") {
  if (!isFamilySource(data)) throw new TypeError("Expected grouped family rows");
  for (const group of data) {
    if (!Array.isArray(group) || !group.length) throw new TypeError("Expected a nonempty family group");
    for (const member of group) {
      if (!isPlainObject(member) || member.hybrid || member.vertical) {
        throw new TypeError("Canvas family groups require ordinary member records");
      }
      member.level = level;
      if (parentId !== void 0) member.parentId = parentId;
      if (member.children?.length) familyRows(member.children, level + 1, member[key], key);
    }
  }
  return data;
}
function normalizeDatasource(data, nodeId) {
  if (!Array.isArray(data) || isFamilySource(data)) {
    return data;
  }
  if (!data.length) {
    return {};
  }
  const nodes = /* @__PURE__ */ new Map();
  const roots2 = [];
  data.forEach(function(row) {
    const id = row && row[nodeId];
    if (!isPlainObject(row) || typeof id !== "string" && typeof id !== "number" || id === "" || typeof id === "number" && !Number.isFinite(id)) {
      throw new TypeError("Flat datasource rows must have a nonempty string or finite numeric node ID");
    }
    const key = String(id);
    if (nodes.has(key)) {
      throw new Error("Duplicate node ID in flat datasource: " + key);
    }
    const { children: _children, ...record2 } = row;
    nodes.set(key, record2);
  });
  nodes.forEach(function(node2) {
    if (node2.parent_id === null || node2.parent_id === void 0) {
      roots2.push(node2);
    } else {
      const parent = nodes.get(String(node2.parent_id));
      if (!parent) {
        throw new Error("Missing parent in flat datasource: " + node2.parent_id);
      }
      (parent.children ?? (parent.children = [])).push(node2);
    }
  });
  if (roots2.length !== 1) {
    throw new Error("Flat datasource must contain exactly one root");
  }
  const pending2 = [roots2[0]];
  let visitedCount = 0;
  let node;
  while ((node = pending2.pop()) !== void 0) {
    visitedCount += 1;
    if (node.children) {
      for (const child of node.children) pending2.push(child);
    }
  }
  if (visitedCount !== nodes.size) {
    throw new Error("Flat datasource contains a cycle");
  }
  return roots2[0];
}
function treeVisibility() {
  const hiddenPeers = /* @__PURE__ */ new WeakSet();
  const filtered = /* @__PURE__ */ new Set();
  const path = [];
  function transfer(node, copy) {
    if (hiddenPeers.has(node)) hiddenPeers.add(copy);
    if (filtered.delete(node)) filtered.add(copy);
    const index = path.indexOf(node);
    if (index >= 0) path[index] = copy;
  }
  function filterPeers(parent, node, hidden, direction) {
    const children2 = childrenOfNode(parent);
    const index = children2.indexOf(node);
    children2.forEach((peer, i) => {
      if (peer === node || !direction || (direction === "left" ? i < index : i > index)) {
        if (hidden && peer !== node) hiddenPeers.add(peer);
        else hiddenPeers.delete(peer);
      }
    });
    if (children2.some((peer) => hiddenPeers.has(peer))) filtered.add(parent);
    else filtered.delete(parent);
  }
  return { path, hiddenPeers, filtered, transfer, filterPeers };
}
function cloneDatasource(data, states, viewport) {
  if (Array.isArray(data)) {
    return data.map((item) => cloneDatasource(item, states, viewport));
  }
  if (!isPlainObject(data)) {
    return data;
  }
  const copy = Object.assign({}, data);
  viewport?.visibility.transfer(data, copy);
  if (viewport && viewport.selected === data) viewport.selected = copy;
  const closed = states?.get(data);
  if (closed !== void 0) states?.set(copy, closed);
  if (Array.isArray(data.children)) {
    copy.children = data.children.map((child) => cloneDatasource(child, states, viewport));
  }
  return copy;
}
function findDataLocation(datasource, target) {
  const visit = function(data, parent, list, index, outerList, outerIndex) {
    if (Array.isArray(data)) {
      for (const [itemIndex, item] of data.entries()) {
        const found = visit(item, parent, data, itemIndex, list, index);
        if (found) return found;
      }
    } else if (data === target) {
      return { parent, list, index, outerList, outerIndex };
    } else if (data?.children) {
      return visit(data.children, data, null, -1, null, -1);
    }
    return null;
  };
  return visit(datasource, null, null, -1, null, -1);
}
function detachFamilyMember(location) {
  const { list, index, outerList, outerIndex, parent } = location;
  if (!list) throw new RangeError("Expected a family member");
  list.splice(index, 1);
  if (!list.length && outerList) outerList.splice(outerIndex, 1);
  if (parent?.children && !parent.children.length) delete parent.children;
}
function hasHybridNodes(data) {
  if (Array.isArray(data)) {
    return data.some(hasHybridNodes);
  }
  return !!data && (data.hybrid === true || Array.isArray(data.children) && data.children.some(hasHybridNodes));
}
var isPlainObject;
var init_TreeData = __esm({
  "src/models/TreeData.ts"() {
    "use strict";
    isPlainObject = (value) => Object.prototype.toString.call(value) === "[object Object]";
  }
});

// src/models/GraphData.ts
function makeGraph(data, opts) {
  const format = opts.dataFormat ?? "auto";
  if (format === "tree") return;
  if (format !== "auto" && format !== "graph") throw new TypeError("dataFormat must be auto, tree or graph");
  if (format === "auto" && (!isPlainObject(data) || !("nodes" in data && "edges" in data) || "children" in data || opts.nodeId !== "nodes" && opts.nodeId !== "edges" && opts.nodeId in data)) return;
  if (opts.edgeTypes !== void 0) {
    if (!isPlainObject(opts.edgeTypes)) throw new TypeError("edgeTypes must be a mapping of relationship types");
    for (const [kind, style] of Object.entries(opts.edgeTypes)) {
      if (!isPlainObject(style) || style.label !== void 0 && typeof style.label !== "string" || style.lineStyle !== void 0 && style.lineStyle !== "solid" && style.lineStyle !== "dashed") {
        throw new TypeError(`Invalid edgeTypes entry: ${kind}; expected a label and/or a solid or dashed lineStyle`);
      }
    }
  }
  if (opts.direction !== "t2b" || opts.compact || opts.verticalLevel || opts.draggable || opts.sortableSiblings) {
    throw new Error("Graph mode uses a top-down layout without tree drag or sibling sorting");
  }
  const graph = indexGraph(data, opts.nodeId, opts.visibleLevel);
  if (opts.graphDraggable || opts.graphClipboard) {
    for (const [id, vertex] of graph.byId) {
      const position = vertex.data.graphPosition;
      if (position === void 0) continue;
      if (!isPlainObject(position) || !Number.isFinite(position.x) || !Number.isFinite(position.y) || position.x < 0 || position.y < 0) {
        throw new TypeError(`Invalid graphPosition for ${id}; expected nonnegative finite x and y coordinates`);
      }
      vertex.data.graphPosition = { x: Math.round(position.x), y: Math.round(position.y) };
    }
  }
  return graph;
}
function indexGraph(data, nodeId, visibleLevel = Infinity) {
  if (!isPlainObject(data) || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new TypeError("Graph data requires nodes and edges arrays");
  const graph = { data: { nodes: [], edges: [] }, byId: /* @__PURE__ */ new Map(), order: [] };
  const validId = (id) => typeof id === "string" ? id.length > 0 : typeof id === "number" && Number.isFinite(id);
  for (const item of data.nodes) {
    if (!isPlainObject(item) || !validId(item[nodeId])) throw new TypeError("Graph nodes require a nonempty string or finite numeric ID");
    if ("children" in item || "parent_id" in item) throw new Error("Graph nodes use edges, not children or parent_id");
    const id = String(item[nodeId]);
    if (graph.byId.has(id)) throw new Error("Duplicate graph node ID: " + id);
    const record2 = { ...item };
    graph.data.nodes.push(record2);
    graph.byId.set(id, { data: record2, parents: /* @__PURE__ */ new Set(), children: /* @__PURE__ */ new Map(), rank: 0, collapsed: item.collapsed === true });
  }
  for (const edge of data.edges) {
    if (!isPlainObject(edge) || !validId(edge.from) || !validId(edge.to)) throw new TypeError("Graph edges require from and to node IDs");
    const from = graph.byId.get(String(edge.from)), to = graph.byId.get(String(edge.to));
    if (!from || !to) throw new Error(`Unknown graph edge endpoint: ${edge.from} -> ${edge.to}`);
    if (from.children.has(to)) throw new Error(`Duplicate graph edge: ${edge.from} -> ${edge.to}`);
    if (edge.kind !== void 0 && typeof edge.kind !== "string") throw new TypeError("Graph edge kind must be a string");
    const record2 = { ...edge, from: edge.from, to: edge.to };
    from.children.set(to, record2);
    to.parents.add(from);
    graph.data.edges.push(record2);
  }
  const remaining = /* @__PURE__ */ new Map();
  for (const v of graph.byId.values()) {
    remaining.set(v, v.parents.size);
    if (!v.parents.size) graph.order.push(v);
  }
  for (let i = 0; i < graph.order.length; i++) {
    const v = graph.order[i];
    for (const child of v.children.keys()) {
      child.rank = Math.max(child.rank, v.rank + 1);
      const n = remaining.get(child) - 1;
      remaining.set(child, n);
      if (!n) graph.order.push(child);
    }
  }
  if (graph.order.length !== graph.byId.size) throw new Error("Graph contains a reporting cycle");
  for (const v of graph.order) if (v.rank + 1 >= visibleLevel) v.collapsed = true;
  return graph;
}
function compareGraphs(before, after, { nodeId = "id", nodeTitle = "name" } = {}) {
  const old = indexGraph(before, nodeId), next = indexGraph(after, nodeId);
  const name = (vertex, id) => {
    if (!vertex) return void 0;
    const value = vertex.data[nodeTitle];
    if (value !== void 0 && typeof value !== "string") throw new TypeError(`Expected a string ${nodeTitle} on node ${id}`);
    return value ?? id;
  };
  const nodes = [];
  for (const id of /* @__PURE__ */ new Set([...old.byId.keys(), ...next.byId.keys()])) {
    const before2 = name(old.byId.get(id), id), after2 = name(next.byId.get(id), id);
    nodes.push({ id, before: before2, after: after2, status: before2 === void 0 ? "added" : after2 === void 0 ? "removed" : before2 !== after2 ? "renamed" : "unchanged" });
  }
  const lookup = (graph, edge) => {
    const to = graph.byId.get(String(edge.to));
    return to && graph.byId.get(String(edge.from))?.children.get(to);
  };
  const edges = { started: [], ended: [], changed: [], continuing: [] };
  for (const edge of old.data.edges) if (!lookup(next, edge)) edges.ended.push(edge);
  for (const edge of next.data.edges) {
    const previous = lookup(old, edge);
    if (!previous) edges.started.push(edge);
    else if (previous.kind !== edge.kind) edges.changed.push({ before: previous, after: edge });
    else edges.continuing.push(edge);
  }
  return { nodes, edges };
}
function graphVertex(graph, id) {
  const vertex = graph.byId.get(String(id));
  if (!vertex) throw new RangeError(`Node ID not found: ${id}`);
  return vertex;
}
function graphRelations(v, relation) {
  if (relation === "parent") return Array.from(v.parents);
  if (relation === "children") return Array.from(v.children.keys());
  return Array.from(new Set(Array.from(v.parents).flatMap((p) => Array.from(p.children.keys())).filter((s) => s !== v)));
}
var init_GraphData = __esm({
  "src/models/GraphData.ts"() {
    "use strict";
    init_TreeData();
  }
});

// src/renderers/CanvasView.ts
function clampValue(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
function minimapAxis(size, visible, scale) {
  const handle = Math.max(Math.min(size, visible) * scale, 12);
  const travel = Math.max(0, size * scale - handle);
  return { handle, travel, ratio: size > visible ? travel / (size - visible) : 0 };
}
var CanvasProjection, CanvasViewport, CanvasCards;
var init_CanvasView = __esm({
  "src/renderers/CanvasView.ts"() {
    "use strict";
    CanvasProjection = class {
      constructor(direction, size) {
        this.size = size;
        this.extent = () => {
          const { width, height } = this.size();
          return this.horizontal ? { width: height, height: width } : { width, height };
        };
        this.project = (x, y) => {
          if (this.across < 0) x = this.size().width - x;
          if (this.depth < 0) y = this.size().height - y;
          return this.horizontal ? { x: y, y: x } : { x, y };
        };
        this.unproject = (point) => {
          const x = this.horizontal ? point.y : point.x, y = this.horizontal ? point.x : point.y;
          return { x: this.across < 0 ? this.size().width - x : x, y: this.depth < 0 ? this.size().height - y : y };
        };
        this.horizontal = direction === "l2r" || direction === "r2l";
        this.across = direction === "b2t" ? -1 : 1;
        this.depth = direction === "b2t" || direction === "r2l" ? -1 : 1;
        this.axes = this.horizontal ? [0, this.across, this.depth, 0] : [this.across, 0, 0, this.depth];
      }
    };
    CanvasViewport = class {
      constructor(view, layer, projection) {
        this.view = view;
        this.layer = layer;
        this.projection = projection;
        this.minimapBounds = () => {
          const rect = this.view.getBoundingClientRect();
          return {
            ...this.projection.extent(),
            scale: this.layer.scaleX,
            left: rect.left + this.layer.x,
            top: rect.top + this.layer.y
          };
        };
        this.minimapViewport = (bounds, scale) => {
          const x = minimapAxis(bounds.width, this.view.clientWidth / bounds.scale, scale);
          const y = minimapAxis(bounds.height, this.view.clientHeight / bounds.scale, scale);
          return {
            left: clampValue(-this.layer.x / bounds.scale * x.ratio, 0, x.travel),
            top: clampValue(-this.layer.y / bounds.scale * y.ratio, 0, y.travel),
            width: x.handle,
            height: y.handle
          };
        };
      }
      // The zoom layer operates in projected coordinates, before the container offset.
      local(point) {
        const { x, y, scaleX } = this.layer;
        return { x: x + point.x * scaleX, y: y + point.y * scaleX };
      }
      logical(x, y) {
        const layer = this.layer;
        return this.projection.unproject({ x: (x - layer.x) / layer.scaleX, y: (y - layer.y) / layer.scaleX });
      }
      pointer(event) {
        const bounds = this.view.getBoundingClientRect();
        return this.logical(event.clientX - bounds.left, event.clientY - bounds.top);
      }
      place(point, x, y, scale) {
        this.layer.set({ x: x - point.x * scale, y: y - point.y * scale, scale });
      }
      center(point) {
        this.place(point, this.view.clientWidth / 2, this.view.clientHeight / 2, this.layer.scaleX);
      }
      preserve(previous, next) {
        const { x, y } = this.local(previous);
        this.place(next, x, y, this.layer.scaleX);
      }
      capture(container, point) {
        const rect = this.view.getBoundingClientRect();
        const { x, y } = this.local(point);
        return { x: rect.left - container.left + x, y: rect.top - container.top + y, scale: this.layer.scaleX };
      }
      restore(container, point, state) {
        const rect = this.view.getBoundingClientRect();
        this.place(point, container.left + state.x - rect.left, container.top + state.y - rect.top, state.scale);
      }
      zoom(scale, anchor) {
        const rect = this.view.getBoundingClientRect();
        const x = anchor ? anchor.x - rect.left : rect.width / 2;
        const y = anchor ? anchor.y - rect.top : rect.height / 2;
        const layer = this.layer;
        this.place({ x: (x - layer.x) / layer.scaleX, y: (y - layer.y) / layer.scaleX }, x, y, scale);
      }
      reset(fit, rootX, margin, limits) {
        const { clientWidth: w, clientHeight: h } = this.view;
        const { width, height } = this.projection.extent();
        const scale = clampValue(
          fit ? Math.min((w - 40) / width, (h - 40) / height) : 1,
          limits.zoomoutLimit,
          limits.zoominLimit
        );
        if (fit) return this.place({ x: width / 2, y: height / 2 }, w / 2, h / 2, scale);
        const { depth, horizontal, project } = this.projection;
        const edge = depth > 0 ? margin : (horizontal ? w : h) - margin;
        this.place(project(rootX, 0), horizontal ? edge : w / 2, horizontal ? h / 2 : edge, scale);
      }
      moveFromMinimap(left, top, minimapScale) {
        const size = this.projection.extent();
        const scale = this.layer.scaleX;
        const x = minimapAxis(size.width, this.view.clientWidth / scale, minimapScale);
        const y = minimapAxis(size.height, this.view.clientHeight / scale, minimapScale);
        this.layer.set({
          x: x.ratio ? -clampValue(left, 0, x.travel) / x.ratio * scale : this.layer.x,
          y: y.ratio ? -clampValue(top, 0, y.travel) / y.ratio * scale : this.layer.y,
          scale
        });
      }
    };
    CanvasCards = class {
      constructor(host, before, index, notify, resize) {
        this.host = host;
        this.before = before;
        this.index = index;
        this.notify = notify;
        this.resize = resize;
        this.mounted = /* @__PURE__ */ new Map();
        this.listeners = /* @__PURE__ */ new WeakMap();
        this.visible = /* @__PURE__ */ new Set();
        this.disposed = false;
        this.schedule = () => {
          if (this.frame !== void 0 || this.disposed) return;
          this.frame = this.win.requestAnimationFrame(() => {
            this.frame = void 0;
            this.end();
            if (!this.resize || this.disposed) return;
            let w = 0, h = 0;
            for (const node of this.visible) {
              const card = this.mounted.get(node);
              if (!card) continue;
              w = Math.max(w, card.offsetWidth);
              h = Math.max(h, card.offsetHeight);
            }
            if (!this.disposed && w && h) this.resize?.(w, h);
          });
        };
        this.remove = (node) => {
          const card = this.mounted.get(node);
          if (!card) return;
          this.observer?.unobserve(card);
          this.listeners.get(card)?.abort();
          this.listeners.delete(card);
          this.mounted.delete(node);
          this.visible.delete(node);
          this.index.delete(node);
          this.notify("cardunmount.orgchart", node, card);
          card.remove();
        };
        const win = host.ownerDocument.defaultView;
        if (!win) throw new Error("Canvas cards need a browser window");
        this.win = win;
        if (resize) this.observer = new win.ResizeObserver(() => this.schedule());
        host.addEventListener("focusout", this.schedule);
      }
      begin() {
        this.visible.clear();
      }
      get(node) {
        return this.mounted.get(node);
      }
      isVisible(node) {
        return this.visible.has(node);
      }
      place(node, build, x, y, scale, focused, selected) {
        if (this.disposed) return;
        let card = this.mounted.get(node);
        const fresh = !card;
        if (!card) {
          const listeners = new this.win.AbortController();
          card = build(listeners.signal);
          this.listeners.set(card, listeners);
          this.mounted.set(node, card);
          this.index.set(node, card);
          this.host.insertBefore(card, this.before);
          this.observer?.observe(card, { box: "border-box" });
        }
        this.visible.add(node);
        card.style.left = `${x}px`;
        card.style.top = `${y}px`;
        card.style.transform = `scale(${scale}) translate(-50%, -50%)`;
        card.classList.toggle("focused", focused);
        card.classList.toggle("selected", selected);
        if (fresh) this.notify("cardmount.orgchart", node, card);
      }
      end() {
        for (const [node, card] of this.mounted) {
          if (this.visible.has(node)) continue;
          if (card.contains(this.host.ownerDocument.activeElement)) {
            card.style.left = "-100000px";
            continue;
          }
          this.remove(node);
        }
      }
      destroy() {
        this.disposed = true;
        this.host.removeEventListener("focusout", this.schedule);
        if (this.frame !== void 0) this.win.cancelAnimationFrame(this.frame);
        this.observer?.disconnect();
        for (const node of this.mounted.keys()) this.remove(node);
      }
    };
  }
});

// src/layout/GraphGeometry.ts
function orderGraphRanks(ranks) {
  const sweep = (down) => {
    for (let i = 0; i < ranks.length; i++) {
      const row = ranks[down ? i : ranks.length - 1 - i];
      const score = (slot) => {
        const neighbors = down ? slot.up : slot.down;
        return neighbors.length ? neighbors.reduce((sum, n) => sum + n.x, 0) / neighbors.length : slot.x;
      };
      row.sort((a, b) => score(a) - score(b));
      row.forEach((s, j) => {
        s.x = (j + 0.5) / row.length;
      });
    }
  };
  ranks.forEach((row) => row.forEach((s, i) => {
    s.x = (i + 0.5) / row.length;
  }));
  for (let i = 0; i < 3; i++) {
    sweep(true);
    sweep(false);
  }
}
function positionGraphRanks(ranks) {
  const gap = 24;
  const widths = ranks.map((row) => row.reduce((sum, s) => sum + s.width + gap, -gap));
  const width = widths.reduce((max, w) => Math.max(max, w), 0);
  ranks.forEach((row, i) => {
    let left = (width - widths[i]) / 2;
    for (const s of row) {
      s.x = left + s.width / 2;
      left += s.width + gap;
    }
  });
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < ranks.length; i++) {
      const row = ranks[pass % 2 ? ranks.length - 1 - i : i];
      let left = 0;
      for (const s of row) {
        const degree = s.up.length + s.down.length;
        const wanted = degree ? (s.up.reduce((sum, n) => sum + n.x, 0) + s.down.reduce((sum, n) => sum + n.x, 0)) / degree : s.x;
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
function routeMovedGraphEdge(start, end, obstacles, occupied) {
  if ([...start, ...end].some((coordinate) => coordinate < 0)) return void 0;
  const outerX = Math.max(start[0], end[0], ...obstacles.map((r) => r[2])) + graphClearance;
  const outerY = Math.max(start[1], end[1], ...obstacles.map((r) => r[3])) + graphClearance;
  const axis = (i, outer) => [.../* @__PURE__ */ new Set([
    0,
    outer,
    start[i],
    end[i],
    ...obstacles.flatMap((r) => [r[i], r[i + 2]])
  ])].filter((n) => n >= 0).sort((a, b) => a - b);
  const xs = axis(0, outerX), ys = axis(1, outerY);
  const targetX = xs.indexOf(end[0]), targetY = ys.indexOf(end[1]);
  const open = [], best = /* @__PURE__ */ new Map();
  const id = (x, y, dir) => (y * xs.length + x) * 2 + dir;
  function enqueue(x, y, dir, cost, prev) {
    const key = id(x, y, dir);
    if (cost >= (best.get(key) ?? Infinity)) return;
    best.set(key, cost);
    const step = { x, y, dir, cost, score: cost + Math.abs(xs[x] - end[0]) + Math.abs(ys[y] - end[1]), prev };
    let i = open.length;
    while (i > 0) {
      const parent = i - 1 >> 1;
      if (open[parent].score <= step.score) break;
      open[i] = open[parent];
      i = parent;
    }
    open[i] = step;
  }
  function dequeue() {
    const first = open[0], last = open.pop();
    if (!open.length) return first;
    let i = 0;
    while (i * 2 + 1 < open.length) {
      let child = i * 2 + 1;
      if (child + 1 < open.length && open[child + 1].score < open[child].score) child++;
      if (last.score <= open[child].score) break;
      open[i] = open[child];
      i = child;
    }
    open[i] = last;
    return first;
  }
  enqueue(xs.indexOf(start[0]), ys.indexOf(start[1]), 1, 0);
  while (open.length) {
    const step = dequeue(), { x, y, dir, cost } = step;
    if (best.get(id(x, y, dir)) !== cost) continue;
    if (x === targetX && y === targetY) {
      const result = [];
      for (let link = step; link; link = link.prev) result.push([xs[link.x], ys[link.y]]);
      return result.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= xs.length || ny < 0 || ny >= ys.length) continue;
      const a = [xs[x], ys[y]], b = [xs[nx], ys[ny]];
      if (obstacles.some((rect) => graphBlocked([a, b], rect))) continue;
      const along = dx ? 0 : 1, across = 1 - along;
      const length = Math.abs(b[along] - a[along]);
      const crowded = occupied.some(([c, d]) => c[across] === d[across] && Math.abs(a[across] - c[across]) < 5 && graphOverlap(a[along], b[along], Math.min(c[along], d[along]), Math.max(c[along], d[along])));
      enqueue(nx, ny, along, cost + length * (crowded ? 3 : 1) + (along === dir ? 0 : 16), step);
    }
  }
  return void 0;
}
function simplifyGraphRoute(points) {
  const route = [points[0]];
  for (const [, b] of graphSegments(points)) {
    const last = route[route.length - 1], before = route[route.length - 2];
    if (before && (last[0] === before[0] && last[0] === b[0] || last[1] === before[1] && last[1] === b[1])) {
      route[route.length - 1] = b;
    } else route.push(b);
  }
  return route;
}
function visibleGraph(graph, visibleLevel) {
  const visible = /* @__PURE__ */ new Set();
  for (const v of graph.order) {
    if (!v.parents.size && visibleLevel !== 0) visible.add(v);
    if (visible.has(v) && !v.collapsed) for (const child of v.children.keys()) visible.add(child);
  }
  return visible;
}
function graphLayout(graph, edgeTypes) {
  const styles = new Map(Object.entries(edgeTypes ?? {}));
  const legend = /* @__PURE__ */ new Map();
  const ranks = [];
  const slots = /* @__PURE__ */ new Map();
  const addSlot = (rank, vertex) => {
    const slot = { rank, vertex, up: [], down: [], x: 0, width: 12, height: 0 };
    (ranks[rank] || (ranks[rank] = [])).push(slot);
    return slot;
  };
  for (const v of graph.order) slots.set(v, addSlot(v.rank, v));
  const gaps = ranks.map(() => []);
  const routes = [];
  for (const from of graph.order) {
    for (const [to, edge] of from.children) {
      const hops = [];
      let a = slots.get(from);
      for (let rank = from.rank + 1; rank <= to.rank; rank++) {
        const b = rank === to.rank ? slots.get(to) : addSlot(rank);
        const hop = { a, b, start: 0, end: 0, track: 0, shown: true };
        a.down.push(b);
        b.up.push(a);
        gaps[rank - 1].push(hop);
        hops.push(hop);
        a = b;
      }
      if (edge.kind !== void 0 && !legend.has(edge.kind)) {
        const style = styles.get(edge.kind);
        legend.set(edge.kind, { label: style?.label ?? edge.kind, dashed: style?.lineStyle === "dashed" });
      }
      routes.push({ from, to, edge, hops });
    }
  }
  orderGraphRanks(ranks);
  return { ranks, slots, gaps, routes, legend };
}
function placeGraph(baseRects, routePaths, horizontal, preview) {
  const layout = new Map(baseRects), moved = /* @__PURE__ */ new Set();
  for (const [v, [l, t, r, b]] of baseRects) {
    const saved = v.data.graphPosition;
    const origin = preview?.origins.get(v);
    const point = preview && origin ? [origin[0] + preview.dx, origin[1] + preview.dy] : saved && [saved.x, saved.y];
    if (!point) continue;
    const [x, y] = horizontal ? [point[0], t] : point;
    if (x === l && y === t) continue;
    layout.set(v, [x, y, x + r - l, y + b - t]);
    moved.add(v);
  }
  const changedRects = [...moved].map((v) => graphPad(layout.get(v)));
  for (const v of moved) {
    const [l, t, r, b] = graphPad(layout.get(v));
    for (const [other, rect] of layout) {
      if (other !== v && graphOverlap(l, r, rect[0], rect[2]) && graphOverlap(t, b, rect[1], rect[3])) return;
    }
  }
  const routes = /* @__PURE__ */ new Map();
  const reroute = [];
  for (const entry of routePaths) {
    if (moved.has(entry.from) || moved.has(entry.to) || graphSegments(entry.route).some((segment) => changedRects.some((rect) => graphBlocked(segment, rect)))) {
      reroute.push(entry);
    } else routes.set(entry, entry.route);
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
    if (!horizontal) {
      const sides = ([l, t, r, b2], other) => {
        const y = Math.round((t + b2) / 2);
        const candidates = [[[r, y], [r + graphClearance, y]], [[l, y], [l - graphClearance, y]]];
        return other[2] <= l ? candidates.reverse() : candidates;
      };
      exits.push(...sides(from, to));
      entries.push(...sides(to, from), [[b[0], to[3]], [b[0], to[3] + graphClearance]]);
    }
    let nextRoute;
    for (const [port, stub] of exits) {
      if ([...layout].some(([v, rect]) => v !== entry.from && graphBlocked([port, stub], rect))) continue;
      for (const [destination, approach] of entries) {
        if ([...layout].some(([v, rect]) => v !== entry.to && graphBlocked([approach, destination], rect))) continue;
        const middle = routeMovedGraphEdge(stub, approach, obstacles, occupied);
        if (!middle) continue;
        nextRoute = simplifyGraphRoute([port, ...middle, destination]);
        break;
      }
      if (nextRoute) break;
    }
    if (!nextRoute) return;
    routes.set(entry, nextRoute);
    occupied.push(...graphSegments(nextRoute));
  }
  return { layout, routes };
}
var graphClearance, graphSegments, graphOverlap, graphBlocked, graphPad, graphDash;
var init_GraphGeometry = __esm({
  "src/layout/GraphGeometry.ts"() {
    "use strict";
    graphClearance = 8;
    graphSegments = (points) => points.slice(1).flatMap((b, i) => {
      const a = points[i];
      return a[0] === b[0] && a[1] === b[1] ? [] : [[a, b]];
    });
    graphOverlap = (a, b, c, d) => Math.min(Math.max(a, b), d) > Math.max(Math.min(a, b), c);
    graphBlocked = ([a, b], [l, t, r, d]) => a[0] === b[0] ? a[0] > l && a[0] < r && graphOverlap(a[1], b[1], t, d) : a[1] > t && a[1] < d && graphOverlap(a[0], b[0], l, r);
    graphPad = ([l, t, r, b]) => [l - graphClearance, t - graphClearance, r + graphClearance, b + graphClearance];
    graphDash = [6, 4];
  }
});

// src/core/Changes.ts
function projectChanges(chart, detail) {
  const state = chart.interaction;
  if (detail.changes.some((change) => change.kind === "replace" || detail.source !== "edit" && !change.fields)) {
    const id = state.selected?.[chart.options.nodeId];
    state.replaceGraph([]);
    state.focus = void 0;
    state.select();
    if (detail.source !== "edit" && (typeof id === "string" || typeof id === "number")) {
      if (chart.graph) state.select(chart.graph.byId.get(String(id))?.data);
      else if (chart.tree) {
        try {
          const path = chart.tree.locate(id);
          state.select(path[path.length - 1]);
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
        }
      }
    }
  }
  chart.rendererView?.applyChanges(detail);
}
function publishChanges(chart, changes, source = "edit") {
  if (!changes.length) return;
  if (chart.changes) {
    for (const change of changes) chart.changes.push(change);
    return;
  }
  const detail = { source, changes };
  const tree = chart.tree;
  const removing = tree && changes.some((change) => change.kind === "remove" || source !== "edit" && !change.fields);
  const pruned = removing && chart.interaction.prune((id) => {
    try {
      tree.locate(id);
      return true;
    } catch (error) {
      if (error instanceof RangeError) return false;
      throw error;
    }
  });
  projectChanges(chart, detail);
  if (removing && chart.interaction.selected) {
    const selected = chart.interaction.selected;
    const id = selected[chart.options.nodeId];
    try {
      tree.locate(typeof id === "string" || typeof id === "number" ? id : selected);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      chart.interaction.select();
    }
  }
  if (pruned) chart.chart?.dispatchEvent(createTriggeredEvent(
    "multiselectionchange.orgchart",
    { ids: [...chart.interaction.picked.values()] }
  ));
  notifyChanges(chart, detail);
}
function notifyChanges(chart, detail) {
  if (chart.changes) {
    for (const change of detail.changes) chart.changes.push(change);
    return;
  }
  if (chart.options.minimap) chart.scheduleMinimapUpdate(true);
  chart.chart?.dispatchEvent(createTriggeredEvent("changeset.orgchart", detail));
}
function inversePatch(node, patch) {
  const previous = {};
  const absent = [];
  for (const key of Object.keys(patch)) {
    previous[key] = node[key];
    if (!Object.prototype.hasOwnProperty.call(node, key)) absent.push(key);
  }
  if (absent.length) removals.set(previous, absent);
  return previous;
}
function applyPatch(node, patch) {
  Object.assign(node, patch);
  const absent = removals.get(patch);
  if (absent) for (const key of absent) delete node[key];
  return node;
}
var removals;
var init_Changes = __esm({
  "src/core/Changes.ts"() {
    "use strict";
    init_Elements();
    removals = /* @__PURE__ */ new WeakMap();
  }
});

// src/services/TreeHistory.ts
function roots(data) {
  return Array.isArray(data) ? data : [data];
}
function children(value) {
  return Array.isArray(value) ? value : value.children ?? [];
}
function listAt(list, path) {
  for (const index of path) list = children(list[index]);
  return list;
}
function at(list, path) {
  return listAt(list, path.slice(0, -1))[path[path.length - 1]];
}
function rewrite(list, path, count, items, depth = 0) {
  const index = path[depth];
  if (depth === path.length - 1) {
    if (index < 0 || index + count > list.length) throw new RangeError("Invalid edit location");
    return list.slice(0, index).concat(items, list.slice(index + count));
  }
  const copy = list.slice();
  const current = list[index];
  const next = rewrite(children(current), path, count, items, depth + 1);
  if (Array.isArray(current)) copy[index] = next;
  else {
    const node = { ...current };
    if (next.length) node.children = next;
    else delete node.children;
    copy[index] = node;
  }
  return copy;
}
function findPath(list, match) {
  const path = [];
  function visit(rows) {
    for (let i = 0; i < rows.length; i++) {
      const item = rows[i];
      path.push(i);
      if (Array.isArray(item) ? visit(item) : match(item) || item.children && visit(item.children)) return true;
      path.pop();
    }
    return false;
  }
  if (!visit(list)) throw new RangeError("Cannot locate history target");
  return path;
}
function patchInTree(list, key, id, patch) {
  const path = findPath(list, (node) => String(node[key]) === String(id));
  const current = at(list, path);
  if (Array.isArray(current)) throw new TypeError("Expected a node");
  return { list: rewrite(list, path, 1, [applyPatch({ ...current }, patch)]), inverse: inversePatch(current, patch) };
}
function applyTreeDelta(list, delta) {
  if (delta.op === "move") {
    const { from, to } = delta;
    const unit = at(list, from);
    return { list: rewrite(rewrite(list, from, 1, []), to, 0, [unit]), inverse: { op: "move", from: to, to: from } };
  }
  const { path } = delta;
  if (delta.op === "splice") {
    const index = path[path.length - 1];
    const removed = listAt(list, path.slice(0, -1)).slice(index, index + delta.count);
    return {
      list: rewrite(list, path, delta.count, delta.items),
      inverse: { op: "splice", path, count: delta.items.length, items: cloneDatasource(removed) }
    };
  }
  const { child } = delta;
  const current = at(list, path);
  if (delta.op === "unwrap") {
    const promoted = at([current], child);
    const shell = rewrite([current], child, 1, [{}])[0];
    if (Array.isArray(shell)) throw new TypeError("Expected a parent record");
    return { list: rewrite(list, path, 1, [promoted]), inverse: { op: "wrap", path, child, shell: cloneDatasource(shell) } };
  }
  const wrapped = rewrite([delta.shell], child, 1, [current]);
  return { list: rewrite(list, path, 1, wrapped), inverse: { op: "unwrap", path, child } };
}
function captureTreeEdit(chart, action, target, position) {
  const list = roots(chart.datasource);
  const grouped = Array.isArray(chart.datasource);
  const model = chart.tree;
  let node;
  let path;
  if (typeof target === "object") {
    node = target;
    path = findPath(list, (item) => item === node);
  } else {
    if (!model) throw new Error("Tree history requires a tree");
    const chain = model.locate(target);
    node = chain[chain.length - 1];
    if (grouped) path = findPath(list, (item) => item === node);
    else {
      path = [0];
      for (let i = 1; i < chain.length; i++) path.push(children(chain[i - 1]).indexOf(chain[i]));
    }
  }
  const unit = grouped ? path.slice(0, -1) : path;
  if (action === "move") return () => {
    const moved = findPath(roots(chart.datasource), (item) => item === node);
    const from = grouped ? moved.slice(0, -1) : moved;
    if (from.length === unit.length && from.every((index2, i) => index2 === unit[i])) return;
    return { op: "move", from, to: unit };
  };
  if (action === "remove") {
    const single = grouped && listAt(list, unit).length === 1;
    const slot = single ? unit : path;
    const items = cloneDatasource([at(list, slot)]);
    return () => ({ op: "splice", path: slot, count: 0, items });
  }
  if (action === "parent" || action === "siblings" && !grouped && path.length === 1) {
    return () => {
      const wrapper = at(roots(chart.datasource), path);
      if (wrapper === node) return;
      const child = findPath(children(wrapper), (item) => item === node);
      return { op: "unwrap", path, child: [0, ...child] };
    };
  }
  const owner = action === "children" ? path : unit.slice(0, -1);
  const length = listAt(list, owner).length;
  const index = position ? unit[unit.length - 1] + Number(position === "after") : length;
  return () => {
    const count = listAt(roots(chart.datasource), owner).length - length;
    if (count > 0) return { op: "splice", path: [...owner, index], count, items: [] };
    return;
  };
}
var init_TreeHistory = __esm({
  "src/services/TreeHistory.ts"() {
    "use strict";
    init_Changes();
    init_TreeData();
  }
});

// src/services/GraphHistory.ts
function graphDelta(current, desired, key) {
  const live = new Map(current.nodes.map((node) => [String(node[key]), node]));
  const added = /* @__PURE__ */ new Set();
  const result = { remove: [], nodes: [], edges: [], positions: [] };
  desired.nodes.forEach((node, index) => {
    const id = String(node[key]);
    const other = live.get(id);
    if (!other) {
      added.add(id);
      result.nodes.push({ index, item: node });
      return;
    }
    live.delete(id);
    const a = node.graphPosition, b = other.graphPosition;
    if (a?.x !== b?.x || a?.y !== b?.y || "graphPosition" in node !== "graphPosition" in other) {
      result.positions.push({ id, patch: inversePatch(node, { graphPosition: void 0 }) });
    }
  });
  result.remove = [...live.keys()];
  desired.edges.forEach((item, index) => {
    if (added.has(String(item.from)) || added.has(String(item.to))) result.edges.push({ index, item });
  });
  return result;
}
function merge(existing, inserted) {
  const result = [];
  let cursor = 0;
  for (const { index, item } of inserted) {
    while (result.length < index && cursor < existing.length) result.push(existing[cursor++]);
    if (result.length !== index) throw new RangeError("Invalid graph edit location");
    result.push(item);
  }
  while (cursor < existing.length) result.push(existing[cursor++]);
  return result;
}
function applyGraphDelta(current, delta, key) {
  const removed = new Set(delta.remove);
  const positions = new Map(delta.positions.map(({ id, patch }) => [id, patch]));
  const nodes = current.nodes.filter((node) => !removed.has(String(node[key]))).map((node) => {
    const patch = positions.get(String(node[key]));
    if (!patch) return node;
    const next = { ...node };
    applyPatch(next, patch);
    return next;
  });
  const edges = current.edges.filter((edge) => !removed.has(String(edge.from)) && !removed.has(String(edge.to)));
  return { nodes: merge(nodes, delta.nodes), edges: merge(edges, delta.edges) };
}
var init_GraphHistory = __esm({
  "src/services/GraphHistory.ts"() {
    "use strict";
    init_Changes();
  }
});

// src/services/History.ts
function fields(id, patch, kind = "fields") {
  return { type: "fields", id, patch, change: { kind, id, fields: Object.keys(patch) } };
}
function record(chart, commands) {
  const edits = chart.edits;
  if (!edits || edits.busy || !commands.length) return;
  if (edits.batch) {
    for (const command of commands) edits.batch.push(command);
    return;
  }
  edits.past.push(commands);
  const limit = typeof chart.options.history === "number" ? chart.options.history : 30;
  if (edits.past.length > limit) edits.past.splice(0, edits.past.length - limit);
  edits.future.length = 0;
}
function recordPositions(chart, vertices) {
  if (!chart.edits || chart.edits.busy) return;
  const commands = Array.from(vertices, ({ data }) => {
    const id = data[chart.options.nodeId];
    if (typeof id !== "number" && typeof id !== "string") throw new TypeError("Expected a graph node ID");
    return fields(id, inversePatch(data, { graphPosition: void 0 }), "move");
  });
  record(chart, commands);
}
function replaceGraph(chart, data) {
  const next = makeGraph(data, chart.options);
  if (!next || !chart.graph) throw new TypeError("Expected graph data");
  for (const [key, vertex] of next.byId) vertex.collapsed = chart.graph.byId.get(key)?.collapsed ?? vertex.collapsed;
  Object.assign(chart.graph, next);
  chart.datasource = chart.opts.data = chart.options.data = next.data;
  if (chart.chart) setState(chart.chart, "datasource", next.data);
}
function commitGraph(chart, data) {
  if (!chart.graph || !chart.rendererView || !chart.chart) throw new Error("Expected a mounted graph");
  const before = chart.graph.data;
  const detail = { source: "edit", changes: [{ kind: "replace" }] };
  replaceGraph(chart, data);
  projectChanges(chart, detail);
  if (chart.interaction.placementBlocked) {
    replaceGraph(chart, before);
    projectChanges(chart, detail);
    return false;
  }
  if (chart.edits && !chart.edits.busy && chart.graph) {
    const delta = graphDelta(chart.graph.data, before, chart.options.nodeId);
    record(chart, [{ type: "graph", delta, change: { kind: "replace" } }]);
  }
  notifyChanges(chart, detail);
  return true;
}
function treeEdit(chart, action, target, apply, position) {
  const edits = chart.edits;
  if (edits?.busy) return apply();
  const finish = edits && !chart.graph && captureTreeEdit(chart, action, target, position);
  const id = typeof target === "object" ? target[chart.options.nodeId] : target;
  const change = {
    kind: action === "remove" || action === "move" ? action : "insert",
    id: typeof id === "string" || typeof id === "number" ? id : void 0
  };
  apply();
  if (!chart.chart) return;
  if (finish && chart.edits === edits) {
    const delta = finish();
    if (!delta) return;
    record(chart, [{ type: "tree", change, delta }]);
  }
  publishChanges(chart, [change]);
}
function editFields(chart, apply, id, patch) {
  const edits = chart.edits;
  if (edits?.busy) return apply();
  const command = edits && fields(id, inversePatch(resolveRecord(chart, id), patch));
  const result = apply();
  if (command && chart.edits === edits && chart.chart) record(chart, [command]);
  publishChanges(chart, [{ kind: "fields", id, fields: Object.keys(patch) }]);
  return result;
}
function commitBatch(chart) {
  const edits = chart.edits;
  if (!edits?.batch) return;
  const commands = edits.batch;
  edits.batch = void 0;
  record(chart, commands);
}
function replayStructure(chart, commands) {
  const key = chart.options.nodeId;
  let graph = chart.graph?.data;
  let tree = roots(chart.datasource);
  const inverse = [];
  for (const command of commands) {
    const { change } = command;
    if (command.type === "graph") {
      if (!graph) throw new TypeError("Graph command requires graph data");
      const next = applyGraphDelta(graph, command.delta, key);
      inverse.push({ type: "graph", change, delta: graphDelta(next, graph, key) });
      graph = next;
    } else if (command.type === "tree") {
      const result = applyTreeDelta(tree, command.delta);
      tree = result.list;
      const kind = change.kind === "insert" ? "remove" : change.kind === "remove" ? "insert" : change.kind;
      inverse.push({ type: "tree", change: { ...change, kind }, delta: result.inverse });
    } else if (graph) {
      const nodes = graph.nodes.slice();
      const index = nodes.findIndex((node) => String(node[key]) === String(command.id));
      if (index < 0) throw new RangeError("Missing graph history target");
      inverse.push({ ...command, patch: inversePatch(nodes[index], command.patch) });
      nodes[index] = { ...nodes[index] };
      applyPatch(nodes[index], command.patch);
      graph = { ...graph, nodes };
    } else {
      const result = patchInTree(tree, key, command.id, command.patch);
      inverse.push({ ...command, patch: result.inverse });
      tree = result.list;
    }
  }
  if (graph && chart.graph) {
    replaceGraph(chart, graph);
  } else {
    const model = chart.tree;
    if (!model) throw new TypeError("Expected a tree during replay");
    model.restore(tree);
  }
  return inverse;
}
function replay(chart, undo) {
  const edits = chart.edits;
  if (!edits || edits.busy || edits.batch) return false;
  const from = undo ? edits.past : edits.future, to = undo ? edits.future : edits.past;
  if (!from.length) return false;
  const commands = from[from.length - 1].slice().reverse();
  let inverse = [];
  edits.busy = true;
  try {
    if (commands.every((c) => c.type === "fields")) {
      for (const command of commands) {
        const { id, patch } = command;
        inverse.push({ ...command, patch: inversePatch(resolveRecord(chart, id), patch) });
        chart.updateNode(id, patch);
      }
    } else inverse = replayStructure(chart, commands);
    from.pop();
    to.push(inverse);
  } finally {
    edits.busy = false;
  }
  publishChanges(chart, inverse.map(({ change }) => ({ ...change, fields: change.fields?.slice() })), undo ? "undo" : "redo");
  return true;
}
var init_History = __esm({
  "src/services/History.ts"() {
    "use strict";
    init_Changes();
    init_NodeRef();
    init_TreeHistory();
    init_GraphHistory();
    init_GraphData();
    init_Elements();
  }
});

// src/renderers/SelectionProjection.ts
function registerNote(chart, note) {
  let elements = noteElements.get(chart);
  if (!elements) noteElements.set(chart, elements = /* @__PURE__ */ new Map());
  elements.set(chart.interaction.noteKey(note), note);
}
function forgetNote(chart, note) {
  const key = chart.interaction.noteKey(note);
  chart.interaction.markNote(note, false);
  noteElements.get(chart)?.delete(key);
}
function releaseNotes(chart) {
  noteElements.delete(chart);
  chart.interaction.clearNotes();
}
function markSelection(chart, element, selected) {
  if (element.classList.contains("oc-text-box")) {
    chart.interaction.markNote(element, selected);
  } else {
    const node = chart.graph?.byId.get(element.id)?.data;
    if (node && chart.nodeIndex.get(node) === element) chart.interaction.markGraph(node, selected);
  }
  element.classList.toggle("selected", selected);
}
function observeLegacySelection(chart, root) {
  const state = chart.interaction;
  const Observer = root.ownerDocument.defaultView?.MutationObserver;
  if (!Observer || !chart.graph) return;
  function ingest(records) {
    for (const { target, oldValue } of records) {
      if (!isHtmlElement(target) || !root.contains(target)) continue;
      const selected = target.classList.contains("selected");
      if (selected === (oldValue ?? "").split(/\s+/).includes("selected") || !target.matches(clipboardItem)) continue;
      if (target.classList.contains("oc-text-box")) {
        state.markNote(target, selected);
      } else {
        const node = chart.graph?.byId.get(target.id)?.data;
        if (!node || chart.nodeIndex.get(node) !== target) continue;
        state.markGraph(node, selected);
        if (chart.options.enhancedInteractions) {
          target.setAttribute("aria-selected", String(state.isSelected(target.id, chart.options.nodeId, node)));
        }
      }
    }
  }
  const observer = new Observer(ingest);
  observer.observe(root, { attributes: true, subtree: true, attributeOldValue: true, attributeFilter: ["class"] });
  state.connectLegacy(() => ingest(observer.takeRecords()));
  return () => {
    observer.disconnect();
    state.connectLegacy();
  };
}
function graphSelection(chart, root) {
  const state = chart.interaction;
  const selected = state.selection();
  const items = [];
  for (const node of state.graphNodes) {
    const card = chart.nodeIndex.get(node);
    if (card && root.contains(card) && !card.classList.contains("hidden")) items.push(card);
  }
  for (const key of state.notes) {
    const box = noteElements.get(chart)?.get(key);
    if (box && root.contains(box) && !box.classList.contains("hidden")) items.push(box);
  }
  const focus = state.focus ?? selected;
  if (!items.length && focus) {
    const active = chart.nodeIndex.get(focus);
    if (active && root.contains(active) && !active.classList.contains("hidden")) items.push(active);
  }
  return items;
}
var clipboardItem, noteElements;
var init_SelectionProjection = __esm({
  "src/renderers/SelectionProjection.ts"() {
    "use strict";
    init_Elements();
    clipboardItem = ":is(.graph-stage > .node, .oc-text-layer > .oc-text-box)";
    noteElements = /* @__PURE__ */ new WeakMap();
  }
});

// src/interactions/Clipboard.ts
function createTextBox(chart, root, { x, y, text = "", width = 192, height = 64 }, pasted = false) {
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 || typeof text !== "string") {
    throw new TypeError("Text boxes require finite coordinates, positive dimensions and plain text");
  }
  const doc = root.ownerDocument;
  if (!chart.textLayer) {
    chart.textLayer = root.appendChild(doc.createElement("div"));
    chart.textLayer.className = "oc-text-layer";
  }
  const layer = chart.textLayer;
  chart.rendererView?.syncTextLayer();
  if (pasted) {
    layer.style.minWidth = `${Math.max(parseFloat(layer.style.minWidth) || 0, x + width)}px`;
    layer.style.minHeight = `${Math.max(parseFloat(layer.style.minHeight) || 0, y + height)}px`;
  }
  const box = layer.appendChild(doc.createElement("div"));
  registerNote(chart, box);
  box.className = "oc-text-box";
  box.tabIndex = 0;
  box.setAttribute("aria-label", "Text box. Press Enter to edit.");
  const editor = box.appendChild(doc.createElement("textarea"));
  editor.tabIndex = -1;
  editor.setAttribute("aria-label", "Canvas text");
  editor.placeholder = "Type here\u2026";
  editor.value = text;
  const corner = box.appendChild(doc.createElement("span"));
  corner.className = "oc-text-resize";
  function place(left, top) {
    box.style.left = `${clampValue(left, 0, Math.max(0, layer.clientWidth - box.offsetWidth))}px`;
    box.style.top = `${clampValue(top, 0, Math.max(0, layer.clientHeight - box.offsetHeight))}px`;
  }
  box.style.width = `${width}px`;
  box.style.height = `${height}px`;
  place(x, y);
  function edit() {
    box.classList.add("editing");
    editor.focus({ preventScroll: true });
  }
  box.addEventListener("focusin", () => markSelection(chart, box, true));
  box.addEventListener("focusout", (event) => {
    if (event.relatedTarget === box || event.relatedTarget === editor) return;
    markSelection(chart, box, false);
    if (!editor.value.trim() && layer.isConnected) chart.removeTextBox(box);
  });
  editor.addEventListener("blur", () => box.classList.remove("editing"));
  box.addEventListener("dblclick", (event) => {
    if (event.target === box) edit();
  });
  box.addEventListener("keydown", (event) => {
    if (event.isComposing || event.defaultPrevented) return;
    if (event.key === "Enter" && event.target === box) {
      event.preventDefault();
      edit();
    } else if (event.key === "Escape") box.focus({ preventScroll: true });
    else if (event.key === "Delete" && event.target === box) {
      event.preventDefault();
      chart.removeTextBox(box);
    }
  });
  let drag;
  box.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target === editor) return;
    event.preventDefault();
    box.focus({ preventScroll: true });
    drag = {
      x: event.clientX,
      y: event.clientY,
      left: box.offsetLeft,
      top: box.offsetTop,
      width: box.offsetWidth,
      height: box.offsetHeight,
      resize: event.target === corner
    };
    box.setPointerCapture(event.pointerId);
  });
  box.addEventListener("pointermove", (event) => {
    if (!box.hasPointerCapture(event.pointerId)) return;
    const rect = layer.getBoundingClientRect();
    const dx = (event.clientX - drag.x) * layer.clientWidth / rect.width;
    const dy = (event.clientY - drag.y) * layer.clientHeight / rect.height;
    if (drag.resize) {
      box.style.width = `${clampValue(drag.width + dx, 0, layer.clientWidth - drag.left)}px`;
      box.style.height = `${clampValue(drag.height + dy, 0, layer.clientHeight - drag.top)}px`;
    } else place(drag.left + dx, drag.top + dy);
  });
  if (!text) editor.focus({ preventScroll: true });
  return box;
}
function clearGraphMultiSelection(chart) {
  if (!chart.graph || !chart.chart) return;
  changeGraphSelection(chart, []);
  for (const item of graphSelection(chart, chart.chart)) markSelection(chart, item, false);
}
function bindCardSelection(chart, root) {
  root.addEventListener("pointerdown", (event) => {
    if (event.button || !isElementNode(event.target) || event.target.closest(editingControl)) return;
    const item = event.target.closest(clipboardItem);
    if (item && (event.ctrlKey || event.metaKey)) {
      const selected = new Set(graphSelection(chart, root));
      if (!selected.delete(item)) selected.add(item);
      event.preventDefault();
      event.stopPropagation();
      root.focus({ preventScroll: true });
      markSelection(chart, item, false);
      const ids = [];
      for (const el of selected) {
        if (el.matches(".node")) ids.push(el.id);
        else markSelection(chart, el, true);
      }
      changeSelection(chart);
      changeGraphSelection(chart, ids);
    } else {
      clearGraphMultiSelection(chart);
    }
  }, true);
  root.addEventListener("click", (event) => {
    if ((event.ctrlKey || event.metaKey) && isElementNode(event.target) && !event.target.closest(editingControl) && event.target.closest(clipboardItem)) event.stopImmediatePropagation();
  }, true);
}
function bindClipboard(chart, root, container) {
  root.tabIndex = -1;
  chart.rendererView?.browser.bindClipboardPointer();
  function keydown(event) {
    const target = event.target;
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || !isElementNode(target) || target.closest(editingControl) || target !== container && target.closest(".orgchart") !== root || root.matches(".graph-dragging") || root.querySelector(".graph-dragging")) return;
    const key = event.key.toLowerCase();
    const deleting = key === "delete" && !event.ctrlKey && !event.metaKey;
    if (!deleting && !(event.ctrlKey || event.metaKey)) return;
    if (key === "v" ? !chart.canPaste() : !deleting && !["c", "x"].includes(key) || !graphSelection(chart, root).length && !chart.rendererView?.clipboardIds().length) return;
    event.preventDefault();
    if (event.repeat) return;
    if (deleting) chart.deleteSelection();
    else if (key === "v") chart.pasteSelection();
    else if (key === "x") chart.cutSelection();
    else chart.copySelection();
  }
  container.addEventListener("keydown", keydown);
  chart.disposeClipboard = () => container.removeEventListener("keydown", keydown);
}
function graphCardRect(chart, vertex) {
  return chart.rendererView?.graphRect(vertex);
}
function positionedGraph(chart) {
  const data = chart.getGraph();
  for (const node of data.nodes) {
    const vertex = chart.graph.byId.get(String(node[chart.options.nodeId]));
    const rect = graphCardRect(chart, vertex);
    if (rect) node.graphPosition = { x: rect[0], y: rect[1] };
  }
  return data;
}
function commitClipboardGraph(chart, data) {
  if (commitGraph(chart, data)) return true;
  chart.chart.focus({ preventScroll: true });
  chart.chart.dispatchEvent(createTriggeredEvent("orgchart:clipboardblocked"));
  return false;
}
function storeSelection(chart, action, items) {
  const root = chart.chart;
  if (!root || !chart.graph || !chart.disposeClipboard || !chart.rendererView) return false;
  const selected = new Set(items ?? graphSelection(chart, root));
  const cards = new Set(chart.rendererView.clipboardIds(items?.filter((item) => item.matches(".node")).map((item) => item.id)));
  let count = cards.size;
  for (const item of selected) {
    if (item.closest(".orgchart") !== root || !item.matches(`${clipboardItem}:not(.hidden)`)) throw new Error("Invalid clipboard selection");
    if (!item.matches(".node")) count++;
  }
  if (!count) return false;
  const data = positionedGraph(chart);
  const nodes = [];
  data.nodes = data.nodes.filter((node) => {
    const id = String(node[chart.options.nodeId]);
    if (!cards.has(id)) return true;
    const rect = graphCardRect(chart, graphVertex(chart.graph, id));
    if (!rect) throw new Error("Invalid clipboard selection");
    const [x, y, r, b] = rect;
    nodes.push({ data: node, x, y, width: r - x, height: b - y });
    return false;
  });
  const elements = Array.from(root.querySelectorAll(".oc-text-layer > .oc-text-box"));
  const boxes = chart.getTextBoxes().filter((_, i) => selected.has(elements[i]));
  const edges = structuredClone(data.edges.filter((edge) => cards.has(String(edge.from)) && cards.has(String(edge.to))));
  if (action !== "copy") {
    data.edges = data.edges.filter((edge) => !cards.has(String(edge.from)) && !cards.has(String(edge.to)));
    if (nodes.length && !commitClipboardGraph(chart, data)) return false;
    for (const box of elements) if (selected.has(box)) chart.removeTextBox(box);
    chart.chart.focus({ preventScroll: true });
  }
  if (action !== "delete") chart.clipboard = { nodeId: chart.options.nodeId, nodes, edges, boxes, cut: action === "cut", offset: 0 };
  chart.chart.dispatchEvent(createTriggeredEvent("orgchart:clipboard", { action, count }));
  return true;
}
function freePasteOffset(chart, nodes, offset) {
  const blocked = [];
  for (const vertex of chart.graph.order) {
    const rect = graphCardRect(chart, vertex);
    if (!rect) continue;
    const [l, t, r, b] = graphPad(rect);
    for (const p of nodes) {
      if (graphOverlap(p.y + offset, p.y + offset + p.height, t, b)) blocked.push([l - p.x - p.width, r - p.x]);
    }
  }
  let dx = offset;
  for (const [start, end] of blocked.sort((a, b) => a[0] - b[0])) {
    if (dx > start && dx < end) dx = end;
  }
  return dx;
}
function readClipboard(chart) {
  if (!chart.graph || !chart.chart || !chart.disposeClipboard) return;
  try {
    const clip = chart.clipboard;
    if (clip === void 0) return;
    if (!clip || clip.nodeId !== chart.options.nodeId || typeof clip.cut !== "boolean" || !Number.isSafeInteger(clip.offset) || clip.offset < 0 || !Array.isArray(clip.nodes) || !Array.isArray(clip.edges) || !Array.isArray(clip.boxes) || !(clip.nodes.length || clip.boxes.length)) {
      throw new TypeError("Invalid graph clipboard content");
    }
    for (const item of [...clip.nodes, ...clip.boxes]) {
      if (!item || ![item.x, item.y, item.width, item.height].every(Number.isFinite) || item.x < 0 || item.y < 0 || item.width <= 0 || item.height <= 0) {
        throw new TypeError("Invalid clipboard geometry");
      }
    }
    for (const box of clip.boxes) {
      if (typeof box.text !== "string" || !box.text.trim()) throw new TypeError("Invalid clipboard text box");
    }
    const nodes = clip.nodes.map(({ data, x, y }) => {
      if (data.graphPosition?.x !== x || data.graphPosition.y !== y) throw new TypeError("Inconsistent clipboard position");
      return data;
    });
    indexGraph({ nodes, edges: clip.edges }, clip.nodeId);
    return clip;
  } catch (error) {
    chart.chart.dispatchEvent(createTriggeredEvent("orgchart:clipboardblocked", { error }));
    return;
  }
}
function pasteGraphSelection(chart, point) {
  const clip = readClipboard(chart);
  if (!clip || !chart.graph || !chart.chart) return false;
  const data = positionedGraph(chart);
  if (point && (!Number.isFinite(point.x) || !Number.isFinite(point.y))) throw new TypeError("Invalid paste position");
  const positions = [...clip.nodes, ...clip.boxes];
  const left = Math.min(...positions.map((p) => p.x)), top = Math.min(...positions.map((p) => p.y));
  let dx, dy;
  if (point) {
    const width = Math.max(...positions.map((p) => p.x + p.width)) - left;
    const height = Math.max(...positions.map((p) => p.y + p.height)) - top;
    const extent = chart.rendererView?.minimapBounds();
    const maxX = Math.max(chart.chart.scrollWidth, extent?.width ?? 0) - width;
    const maxY = Math.max(chart.chart.scrollHeight, extent?.height ?? 0) - height;
    if (maxX < 0 || maxY < 0) {
      chart.chart.dispatchEvent(createTriggeredEvent("orgchart:clipboardblocked"));
      return false;
    }
    dx = clampValue(Math.round(point.x), 0, maxX) - left;
    dy = clampValue(Math.round(point.y), 0, maxY) - top;
  } else {
    dy = clip.cut ? 0 : clip.offset + 24;
    dx = freePasteOffset(chart, clip.nodes, dy);
  }
  const idKey = chart.options.nodeId;
  const used = new Set(chart.graph.byId.keys());
  const ids = /* @__PURE__ */ new Map();
  for (const { data: node, x, y } of clip.nodes) {
    const source = String(node[idKey]);
    let id = source, n = 1;
    while (used.has(id) || !clip.cut && id === source) id = `${source}-copy-${n++}`;
    used.add(id);
    const original = node[idKey];
    const pasted = id === source && typeof original === "number" ? original : id;
    ids.set(source, pasted);
    data.nodes.push({
      ...node,
      [idKey]: pasted,
      graphPosition: { x: x + dx, y: y + dy }
    });
  }
  for (const edge of structuredClone(clip.edges)) {
    data.edges.push({ ...edge, from: ids.get(String(edge.from)), to: ids.get(String(edge.to)) });
  }
  if (clip.nodes.length && !commitClipboardGraph(chart, data)) return false;
  const root = chart.chart;
  root.focus({ preventScroll: true });
  for (const el of graphSelection(chart, root)) markSelection(chart, el, false);
  changeGraphSelection(chart, Array.from(ids.values(), String));
  for (const box of clip.boxes) {
    markSelection(chart, createTextBox(chart, root, { ...box, x: box.x + dx, y: box.y + dy }, true), true);
  }
  if (clip.cut) chart.clipboard = void 0;
  else if (!point) clip.offset = dy;
  root.dispatchEvent(createTriggeredEvent("orgchart:clipboard", { action: "paste", count: positions.length }));
  return true;
}
var editingControl;
var init_Clipboard = __esm({
  "src/interactions/Clipboard.ts"() {
    "use strict";
    init_Elements();
    init_GraphData();
    init_CanvasView();
    init_GraphGeometry();
    init_History();
    init_NodeRef();
    init_SelectionProjection();
    init_SelectionProjection();
    editingControl = 'input, textarea, select, button, a, [contenteditable], [role="textbox"]';
  }
});

// src/models/Hierarchy.ts
function canvasData(root, key, includeData, rows) {
  function visit(node, level, parent, vertical) {
    const id = node[key];
    if (typeof id !== "number" && typeof id !== "string" || id === "") return null;
    const record2 = { id: String(id) };
    if (includeData) {
      const { children: children2, ...fields2 } = node;
      Object.assign(record2, fields2);
      if (vertical) record2.vertical = true;
      if (!rows) {
        record2.level = level;
        if (parent !== null) record2.parentId = parent;
      }
    }
    if (rows) {
      delete record2.level;
      delete record2.parentId;
      rows.push(Object.assign(record2, { parent_id: parent }));
    }
    if (node.children?.length) {
      if (isFamilySource(node.children)) throw new TypeError("Canvas requires a tree, not family rows");
      const children2 = [];
      for (const child of node.children) {
        const result = visit(child, level + 1, id, vertical || !!node.hybrid || !!node.vertical);
        if (!result) return null;
        if (!rows) children2.push(result);
      }
      if (!rows) record2.children = children2;
    }
    return record2;
  }
  return visit(root, 1, null, false);
}
function snapshotOf(data) {
  const { children: children2, parentId, level, ...fields2 } = data;
  return fields2;
}
var missingId;
var init_Hierarchy = __esm({
  "src/models/Hierarchy.ts"() {
    "use strict";
    init_TreeData();
    missingId = "Error: All nodes of orghcart to be exported must have data-id attribute!";
  }
});

// src/renderers/ChartNavigation.ts
function bindChartNavigation(host) {
  const { root, container } = host;
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const lifetime = new win.AbortController();
  const capture = { signal: lifetime.signal, capture: true };
  const overlay = doc.createElement("div");
  overlay.className = "oc-marquee";
  let box, held, dragging;
  let timer, frame, suppress = false;
  const touches = /* @__PURE__ */ new Set();
  const editable = (target) => target instanceof win.Element && target.closest(`${host.editing}, .oc-text-box, .edge, .toggleBtn`);
  function stopHold() {
    win.clearTimeout(timer);
    held = void 0;
  }
  function stopPan() {
    if (frame !== void 0) win.cancelAnimationFrame(frame);
    frame = dragging = void 0;
  }
  function cancel() {
    overlay.remove();
    box = void 0;
    stopHold();
    stopPan();
  }
  function edgePan() {
    frame = void 0;
    if (!dragging) return;
    const rect = container.getBoundingClientRect();
    const speed = (distance) => clampValue((42 - distance) / 42, 0, 1) * 14;
    const dx = speed(dragging.clientX - rect.left) - speed(rect.right - dragging.clientX);
    const dy = speed(dragging.clientY - rect.top) - speed(rect.bottom - dragging.clientY);
    if (dx || dy) {
      host.pan(dx, dy);
      frame = win.requestAnimationFrame(edgePan);
    }
  }
  function track(event) {
    dragging = event;
    if (frame === void 0) frame = win.requestAnimationFrame(edgePan);
  }
  function rectangle(event) {
    const start = box;
    return new win.DOMRect(
      Math.min(start.clientX, event.clientX),
      Math.min(start.clientY, event.clientY),
      Math.abs(start.clientX - event.clientX),
      Math.abs(start.clientY - event.clientY)
    );
  }
  root.tabIndex = 0;
  root.setAttribute("role", host.tree ? "tree" : "listbox");
  root.setAttribute("aria-multiselectable", "true");
  container.addEventListener("pointerdown", (event) => {
    if (!(event.target instanceof win.Element) || event.target.closest(".orgchart") !== root || editable(event.target)) return;
    suppress = false;
    if (event.pointerType === "touch") {
      touches.add(event.pointerId);
      if (touches.size > 1) {
        cancel();
        return;
      }
    }
    if (event.button) return;
    const id = host.hit(event);
    if (host.tree && (event.shiftKey || (event.ctrlKey || event.metaKey) && id !== void 0)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      root.focus({ preventScroll: true });
      suppress = true;
      if (event.shiftKey) {
        box = event;
        if (event.isTrusted) root.setPointerCapture(event.pointerId);
        doc.body.append(overlay);
      } else if (id !== void 0) host.choose([id], true);
      return;
    }
    if (id === void 0) return;
    held = event;
    if (host.tree && event.pointerType === "touch") timer = win.setTimeout(() => {
      suppress = true;
      held = void 0;
      root.dispatchEvent(new win.PointerEvent("pointercancel", { pointerId: event.pointerId, pointerType: "touch", bubbles: true }));
      host.choose([id], true);
    }, 500);
  }, capture);
  win.addEventListener("pointermove", (event) => {
    if (box && event.pointerId === box.pointerId) {
      event.stopImmediatePropagation();
      const rect = rectangle(event);
      Object.assign(overlay.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    } else if (held && held.pointerId === event.pointerId && Math.hypot(event.clientX - held.clientX, event.clientY - held.clientY) >= 5) {
      win.clearTimeout(timer);
      if (host.draggable && root.classList.contains("orgchart-canvas")) track(event);
    }
  }, capture);
  let localDrag = false;
  root.addEventListener("dragstart", () => {
    localDrag = true;
  }, capture);
  root.addEventListener("dragover", (event) => {
    if (localDrag && host.draggable && host.tree) track(event);
  }, capture);
  root.addEventListener("dragend", () => {
    localDrag = false;
  }, capture);
  for (const type of ["dragend", "drop"]) win.addEventListener(type, cancel, capture);
  for (const type of ["pointerup", "pointercancel"]) win.addEventListener(type, (event) => {
    if (!box && !held && !touches.has(event.pointerId)) return;
    touches.delete(event.pointerId);
    if (box?.pointerId === event.pointerId) {
      event.stopImmediatePropagation();
      if (type === "pointerup") host.choose(host.inside(rectangle(event)), box.ctrlKey || box.metaKey);
    }
    cancel();
  }, capture);
  root.addEventListener("click", (event) => {
    if (suppress && !editable(event.target)) {
      suppress = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, capture);
  root.addEventListener("keydown", (event) => {
    if (editable(event.target) || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "Enter", " ", "Escape"].includes(event.key)) return;
    if (event.key === "Escape") cancel();
    event.preventDefault();
    host.key(event.key);
  }, capture);
  win.addEventListener("blur", () => {
    touches.clear();
    cancel();
  }, capture);
  return () => {
    lifetime.abort();
    cancel();
  };
}
function animateChart(view, duration, step) {
  const win = view.ownerDocument.defaultView;
  if (!duration || win.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    step(1);
    return;
  }
  const start = win.performance.now();
  let frame = win.requestAnimationFrame(tick);
  function stop() {
    win.cancelAnimationFrame(frame);
    view.removeEventListener("pointerdown", stop, true);
    view.removeEventListener("wheel", stop, true);
  }
  function tick(now) {
    const t = clampValue((now - start) / duration, 0, 1);
    step(1 - (1 - t) ** 3);
    if (t < 1) frame = win.requestAnimationFrame(tick);
    else stop();
  }
  view.addEventListener("pointerdown", stop, true);
  view.addEventListener("wheel", stop, true);
  return stop;
}
var init_ChartNavigation = __esm({
  "src/renderers/ChartNavigation.ts"() {
    "use strict";
    init_CanvasView();
  }
});

// src/interactions/Navigation.ts
function markCard(chart, node, id) {
  node.classList.toggle("oc-match", !!chart.interaction.matches?.has(id));
  node.classList.toggle("oc-picked", !!chart.interaction.picked?.has(id));
  node.classList.toggle("oc-filtered", !!chart.interaction.included && !chart.interaction.included.has(id));
  if (chart.options.enhancedInteractions) {
    node.setAttribute("role", chart.graph ? "option" : "treeitem");
    node.setAttribute("aria-selected", String(chart.interaction.isSelected(id, chart.options.nodeId, chart.graph?.byId.get(id)?.data)));
  }
}
function refreshMarks(chart, reflow) {
  chart.rendererView?.refreshMarks(reflow);
}
function searchChart(chart, query, filter) {
  if (!chart.rendererView) throw new Error("Search requires an initialized chart");
  if (typeof query !== "string" && typeof query !== "function") throw new TypeError("Expected search text or a predicate");
  const { nodeId, nodeTitle, nodeContent } = chart.options;
  const term = typeof query === "string" ? query.trim().toLowerCase() : "";
  const results = [];
  const include = /* @__PURE__ */ new Set();
  const match = (node) => {
    const id = node[nodeId];
    const found = typeof query === "function" ? query(snapshotOf(node)) : String(id).toLowerCase().includes(term) || String(node[nodeTitle] ?? "").toLowerCase().includes(term) || nodeContent !== void 0 && String(node[nodeContent] ?? "").toLowerCase().includes(term);
    if (found && (typeof id === "string" || typeof id === "number")) results.push(id);
    return found;
  };
  function visit(node) {
    let keep = match(node);
    if (node.children) for (const child of node.children) {
      if (Array.isArray(child)) {
        for (const member of child) if (visit(member)) keep = true;
      } else if (visit(child)) keep = true;
    }
    if (keep && filter) include.add(String(node[nodeId]));
    return keep;
  }
  if (term || typeof query === "function") {
    if (chart.graph) {
      const ancestors = chart.graph.order.filter((v) => match(v.data));
      while (filter && ancestors.length) {
        const v = ancestors.pop();
        const key = String(v.data[nodeId]);
        if (include.has(key)) continue;
        include.add(key);
        for (const parent of v.parents) ancestors.push(parent);
      }
    } else {
      const model = chart.tree;
      if (!model) throw new Error("Search requires a tree or graph");
      if (model.family) for (const group of model.family) for (const node of group) visit(node);
      else visit(model.root());
    }
  } else filter = false;
  const reflow = chart.interaction.search(results, filter ? include : void 0);
  refreshMarks(chart, reflow);
  return results;
}
function chooseNodes(chart, ids, toggle) {
  if (!chart.chart || !chart.rendererView || chart.graph) throw new Error("Tree selection requires a tree or family");
  const next = toggle ? new Map(chart.interaction.picked) : /* @__PURE__ */ new Map();
  const selected = chart.interaction.selection()?.[chart.options.nodeId];
  if (toggle && (typeof selected === "string" || typeof selected === "number")) next.set(String(selected), selected);
  for (const id of ids) {
    const key = String(id);
    if (!toggle || !next.delete(key)) next.set(key, id);
  }
  chart.interaction.picked = void 0;
  changeSelection(chart);
  chart.interaction.picked = next;
  refreshMarks(chart, false);
  chart.chart.dispatchEvent(createTriggeredEvent("multiselectionchange.orgchart", { ids: [...next.values()] }));
}
function setupNavigation(chart) {
  const root = chart.chart, container = chart.chartContainer;
  if (!root || !container) return;
  if (chart.options.enhancedInteractions || chart.interaction.matches || chart.interaction.included || chart.interaction.picked) {
    chart.rendererView?.browser.syncAccessibility();
  }
  if (!chart.options.enhancedInteractions) return;
  const { nodeId, nodeTitle } = chart.options;
  const proxy = root.ownerDocument.createElement("span");
  proxy.id = `oc-active-${++navigationSequence}`;
  proxy.style.cssText = "position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden";
  proxy.setAttribute("role", chart.graph ? "option" : "treeitem");
  root.append(proxy);
  function accessible() {
    const node = chart.interaction.selection();
    if (!node) {
      root?.removeAttribute("aria-activedescendant");
      proxy.hidden = true;
      return;
    }
    const el = chart.nodeIndex.get(node);
    proxy.hidden = !!el?.id;
    proxy.textContent = String(node[nodeTitle] ?? node[nodeId]);
    proxy.setAttribute("aria-selected", "true");
    root?.setAttribute("aria-activedescendant", el?.id || proxy.id);
    chart.rendererView?.browser.syncAccessibility();
  }
  root.addEventListener("selectionchange.orgchart", accessible);
  accessible();
  const cleanup = bindChartNavigation({
    root,
    container,
    editing: editingControl,
    tree: !chart.graph,
    draggable: !!(chart.graph ? chart.options.graphDraggable : chart.options.draggable || chart.options.sortableSiblings),
    hit: (event) => chart.rendererView?.browser.hitId(event),
    inside: (rect) => chart.rendererView?.browser.inside(rect) ?? [],
    choose: (ids, toggle) => chooseNodes(chart, ids, toggle),
    pan(dx, dy) {
      if (chart.options.pan) chart.rendererView?.panBy(dx, dy);
    },
    key(key) {
      if (key === "Escape") return chart.clearSelection();
      const selected = chart.interaction.selection();
      const id = selected?.[nodeId];
      function focus(value) {
        if ((typeof value === "string" || typeof value === "number") && chart.centerNode(value, 150)) chart.selectNode(value);
      }
      if (typeof id === "string" || typeof id === "number") {
        const state = chart.getNodeState(id, "children");
        if (key === " ") {
          if (!chart.graph) chooseNodes(chart, [id], true);
          return;
        }
        if (key === "Enter") {
          if (state.exist) state.visible ? chart.hideChildren(id) : chart.showChildren(id);
          return;
        }
        if (key === "ArrowLeft") {
          if (state.visible) return chart.hideChildren(id);
          return focus(chart.getParents(id)[0]?.[nodeId]);
        }
        if (key === "ArrowRight") {
          if (!state.exist) return;
          if (!state.visible) return chart.showChildren(id);
          if (chart.graph) {
            const child = [...graphVertex(chart.graph, id).children.keys()].find((v) => !chart.interaction.included || chart.interaction.included.has(String(v.data[nodeId])));
            return focus(child?.data[nodeId]);
          }
        }
      }
      const model = chart.tree;
      function* visit(node) {
        if (chart.interaction.included && !chart.interaction.included.has(String(node[nodeId]))) return;
        yield node;
        if (node.children?.length && chart.getNodeState(String(node[nodeId]), "children").visible) {
          for (const child of node.children) {
            if (Array.isArray(child)) {
              for (const member of child) yield* visit(member);
            } else yield* visit(child);
          }
        }
      }
      function* visible() {
        if (model?.family) {
          for (const group of model.family) for (const member of group) yield* visit(member);
        } else if (model) yield* visit(model.root());
        else if (chart.graph) {
          const vertices = visibleGraph(chart.graph, chart.options.visibleLevel);
          for (const v of chart.graph.order) if (vertices.has(v)) yield* visit(v.data);
        }
      }
      let previous;
      for (const node of visible()) {
        if (key !== "End" && (!selected || key === "Home" || previous === selected)) return focus(node[nodeId]);
        if (key === "ArrowUp" && node === selected) return focus(previous?.[nodeId]);
        previous = node;
      }
      if (key === "End") focus(previous?.[nodeId]);
    }
  });
  chart.interaction.disposeNavigation = () => {
    cleanup();
    root.removeEventListener("selectionchange.orgchart", accessible);
    proxy.remove();
  };
}
var navigationSequence;
var init_Navigation = __esm({
  "src/interactions/Navigation.ts"() {
    "use strict";
    init_Elements();
    init_NodeRef();
    init_Clipboard();
    init_GraphData();
    init_Hierarchy();
    init_ChartNavigation();
    init_GraphGeometry();
    navigationSequence = 0;
  }
});

// src/core/NodeRef.ts
function resolveRecord(chart, id) {
  if (!chart.rendererView) throw new Error("Node access requires an initialized chart");
  if (chart.graph) return graphVertex(chart.graph, id).data;
  const model = chart.tree;
  if (!model) throw new Error("Node access requires a tree or graph");
  const path = model.locate(id);
  return path[path.length - 1];
}
function liveNode(chart, id) {
  const read = () => resolveRecord(chart, id);
  return Object.freeze({
    id,
    get data() {
      return snapshotOf(read());
    },
    get element() {
      return chart.nodeIndex.get(read()) ?? null;
    },
    state(relation) {
      read();
      return chart.getNodeState(id, relation);
    },
    select() {
      chart.selectNode(id);
    },
    center(duration) {
      return chart.centerNode(id, duration);
    },
    update(patch) {
      read();
      chart.updateNode(id, patch);
    },
    parents() {
      read();
      return chart.getParents(id);
    },
    children() {
      read();
      return chart.getChildren(id);
    },
    siblings() {
      read();
      return chart.getSiblings(id);
    }
  });
}
function eventRef(chart, data) {
  const id = data?.[chart.options.nodeId];
  return typeof id === "string" && id.length || typeof id === "number" && Number.isFinite(id) ? liveNode(chart, id) : null;
}
function nodeEvent(chart, name, data, detail) {
  return Object.assign(createTriggeredEvent(name, detail), { ref: eventRef(chart, data) });
}
function nodeDropEvent(chart, source, parent, target, detail) {
  return Object.assign(nodeEvent(chart, "nodedrop.orgchart", source, detail), {
    parentRef: eventRef(chart, parent),
    targetRef: eventRef(chart, target)
  });
}
function graphMoveEvent(chart, target, name, vertex, x, y, blocked) {
  const detail = { id: vertex.data[chart.options.nodeId], x, y, blocked };
  const event = new (getWindow()).CustomEvent(name, { bubbles: true, detail });
  target.dispatchEvent(Object.assign(event, { ref: eventRef(chart, vertex.data) }));
}
function changeGraphSelection(chart, ids) {
  const graph = chart.graph;
  if (!graph || !chart.rendererView) return;
  const previous = chart.interaction.replaceGraph(ids.map((id) => graphVertex(graph, id).data));
  chart.rendererView.projectGraphSelection(previous);
}
function changeSelection(chart, data) {
  const view = chart.rendererView;
  if (!chart.tree && !chart.graph || !view || !chart.chart) throw new Error("Selection requires an initialized chart");
  if (chart.interaction.picked?.size) {
    chart.interaction.picked.clear();
    refreshMarks(chart, false);
    chart.chart.dispatchEvent(createTriggeredEvent("multiselectionchange.orgchart", { ids: [] }));
  }
  const previous = chart.interaction.selection();
  if (previous === data) return;
  chart.interaction.select(data);
  try {
    view.projectSelection(previous);
  } catch (error) {
    chart.interaction.select(previous);
    throw error;
  }
  chart.chart.dispatchEvent(nodeEvent(chart, "selectionchange.orgchart", data, {
    data: data ? snapshotOf(data) : null,
    previous: previous ? snapshotOf(previous) : null
  }));
}
function relatedData(chart, id, relation) {
  if (chart.graph) return graphRelations(graphVertex(chart.graph, id), relation).map((peer) => snapshotOf(peer.data));
  if (chart.tree) return chart.tree.related(id, relation).map(snapshotOf);
  const node = chart.rendererView?.browser.cardForId?.(id);
  if (!node) throw new RangeError(`Node ID not found: ${id}`);
  const elements = relation === "parent" ? chart.getParents(node) : chart.getRelatedNodes(node, relation);
  return elements.map((el) => snapshotOf(getState(el, "sourceData")));
}
function getParents(node) {
  if (typeof node === "string" || typeof node === "number") return relatedData(this, node, "parent");
  if (this.graph) {
    const v = this.graph.byId.get(node.id);
    if (!v || this.nodeIndex.get(v.data) !== node) return [];
    return Array.from(v.parents, (parent2) => this.nodeIndex.get(parent2.data));
  }
  const parent = this.getParent(node);
  return parent ? [parent] : [];
}
function getParent(node) {
  if (typeof node !== "string" && typeof node !== "number") return this.getRelatedNodes(node, "parent");
  const parents = relatedData(this, node, "parent");
  return parents.length === 1 ? parents[0] : null;
}
function getChildren(node) {
  return typeof node === "string" || typeof node === "number" ? relatedData(this, node, "children") : this.getRelatedNodes(node, "children");
}
function getSiblings(node) {
  return typeof node === "string" || typeof node === "number" ? relatedData(this, node, "siblings") : this.getRelatedNodes(node, "siblings");
}
function validateNodeId(id) {
  if (!(typeof id === "string" && id.length || typeof id === "number" && Number.isFinite(id))) {
    throw new TypeError("Expected a nonempty string or finite numeric node ID");
  }
}
var init_NodeRef = __esm({
  "src/core/NodeRef.ts"() {
    "use strict";
    init_Elements();
    init_Navigation();
    init_GraphData();
    init_Hierarchy();
  }
});

// src/core/Options.ts
function nativeOf(event) {
  return "originalEvent" in event ? event.originalEvent : event;
}
function mergeObjects(...objects) {
  return Object.assign({}, ...objects);
}
function mergeChartOptions(defaults, ...overridesList) {
  const options = mergeObjects({}, defaults);
  options.icons = mergeObjects({}, defaults.icons);
  overridesList.forEach(function(overrides) {
    if (!overrides) {
      return;
    }
    Object.assign(options, overrides, { icons: mergeObjects({}, options.icons, overrides.icons ?? {}) });
    if (Object.prototype.hasOwnProperty.call(overrides, "drag") && !Object.prototype.hasOwnProperty.call(overrides, "draggable")) {
      options.draggable = overrides.drag;
    }
    if (Object.prototype.hasOwnProperty.call(overrides, "visibleLevel") && overrides.visibleLevel === true) {
      options.visibleLevel = defaults.visibleLevel;
    }
  });
  options.visibleLevel = options.visibleLevel === true ? defaults.visibleLevel : options.visibleLevel === false ? 1 : Number(options.visibleLevel);
  if (!Number.isInteger(options.visibleLevel) || options.visibleLevel < 0) {
    throw new RangeError("visibleLevel must be a nonnegative integer or boolean");
  }
  options.zoomoutLimit = Number(options.zoomoutLimit);
  options.zoominLimit = Number(options.zoominLimit);
  if (!Number.isFinite(options.zoomoutLimit) || !Number.isFinite(options.zoominLimit) || options.zoomoutLimit <= 0 || options.zoominLimit < options.zoomoutLimit) {
    throw new RangeError("zoom limits must be positive and zoomoutLimit must not exceed zoominLimit");
  }
  if (!["t2b", "b2t", "l2r", "r2l"].includes(options.direction)) {
    throw new RangeError("direction must be t2b, b2t, l2r, or r2l");
  }
  return options;
}
var init_Options = __esm({
  "src/core/Options.ts"() {
    "use strict";
  }
});

// src/interactions/ContextMenu.ts
function contextTarget(chart, target) {
  const textBox = target.closest(".oc-text-box");
  if (textBox && chart.textLayer?.contains(textBox)) {
    return { type: "textBox", textBox, editor: textBox.querySelector("textarea") };
  }
  const node = target.closest(".node");
  if (node && chart.chart?.contains(node)) {
    return { type: "node", node, data: { ...getState(node, "nodeData") } };
  }
  const line = target.closest(".graph-lines > path[data-from][data-to], [data-oc-from][data-oc-to]");
  if (line && chart.graph) {
    const from = chart.graph.byId.get(line.getAttribute("data-oc-from") ?? line.getAttribute("data-from"));
    const to = chart.graph.byId.get(line.getAttribute("data-oc-to") ?? line.getAttribute("data-to"));
    const edge = from && to && from.children.get(to);
    return edge && { type: "edge", edge: { ...edge } };
  }
  const control = target.closest(".graph-legend, input, textarea, select, button, a, [contenteditable]");
  return control ? { type: "control", control } : { type: "canvas" };
}
function actionMenu(root, items, context, ref) {
  const doc = root.ownerDocument;
  const menu = doc.createElement("div");
  menu.className = "oc-context-menu";
  menu.popover = "auto";
  menu.setAttribute("role", "menu");
  for (const item of items) {
    const button = menu.appendChild(doc.createElement("button"));
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.textContent = item.label;
    button.disabled = !!item.disabled;
    button.addEventListener("click", (event) => {
      const detail = { ...context, menu, item, event };
      if (!root.dispatchEvent(Object.assign(createTriggeredEvent("orgchart:contextmenuaction", detail), { ref })) || !menu.matches(":popover-open")) return;
      if (!item.keepOpen) menu.hidePopover();
      item.action(context, event);
    });
  }
  menu.addEventListener("keydown", (event) => {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const buttons = Array.from(menu.querySelectorAll("button:enabled"));
    const index = buttons.findIndex((button) => button === doc.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  });
  return menu;
}
function trackMenuViewport(root, menu, event) {
  const win = root.ownerDocument.defaultView;
  const controller2 = new win.AbortController();
  const { signal } = controller2;
  const dismiss = () => {
    if (menu.matches(":popover-open")) menu.hidePopover();
  };
  function watchScroll(target, position) {
    const initial = position();
    target.addEventListener("scroll", () => {
      if (position() !== initial) dismiss();
    }, { signal });
  }
  const sizes = /* @__PURE__ */ new Map();
  const size = (el) => `${el.clientWidth}:${el.clientHeight}`;
  const resize = new win.ResizeObserver((entries) => {
    if (entries.some(({ target }) => sizes.get(target) !== size(target))) dismiss();
  });
  const transform = win.getComputedStyle(root).transform;
  const changes = new win.MutationObserver(() => {
    if (win.getComputedStyle(root).transform !== transform) dismiss();
  });
  changes.observe(root, { attributes: true, attributeFilter: ["style", "class"] });
  const clips = [];
  let left = -Infinity, top = -Infinity, right = Infinity, bottom = Infinity;
  let x = 0, y = 0;
  for (let anchor = root; anchor; ) {
    const view = anchor.ownerDocument.defaultView;
    const viewport = view.visualViewport;
    const doc = anchor.ownerDocument.documentElement;
    const l = (viewport?.offsetLeft ?? 0) - x, t = (viewport?.offsetTop ?? 0) - y;
    left = Math.max(left, l);
    top = Math.max(top, t);
    right = Math.min(right, l + Math.min(doc.clientWidth, viewport?.width ?? Infinity));
    bottom = Math.min(bottom, t + Math.min(doc.clientHeight, viewport?.height ?? Infinity));
    view.addEventListener("resize", dismiss, { signal });
    view.addEventListener("pagehide", dismiss, { signal });
    viewport?.addEventListener("resize", dismiss, { signal });
    if (viewport) watchScroll(viewport, () => `${viewport.offsetLeft}:${viewport.offsetTop}`);
    watchScroll(view, () => `${view.scrollX}:${view.scrollY}`);
    for (let el = anchor; el && el !== doc; el = el.parentElement) {
      sizes.set(el, size(el));
      resize.observe(el);
      const scroller = el;
      watchScroll(scroller, () => `${scroller.scrollLeft}:${scroller.scrollTop}`);
      if (el === root || view.getComputedStyle(el).overflow === "visible") continue;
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
    if (!isElementNode(e.target) || menu.contains(e.target)) return;
    const other = e.target.closest(".orgchart");
    if (other && other !== root) dismiss();
  }
  for (const type of ["focusin", "pointerdown", "contextmenu"]) {
    root.ownerDocument.addEventListener(type, switchChart, { capture: true, signal });
  }
  menu.addEventListener("beforetoggle", () => {
    controller2.abort();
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
    if (event.defaultPrevented || !isElementNode(target) || target !== container && target.closest(".orgchart") !== root) return;
    const hit = target === container || target.closest(".oc-text-box") ? contextTarget(chart, target) : chart.rendererView?.browser.menuTarget(event, target);
    if (!hit) return;
    active?.hidePopover();
    const context = { ...hit, target, originalEvent: event };
    let override;
    const request = nodeEvent(chart, "orgchart:contextmenu", hit.type === "node" ? hit.data : void 0, {
      ...context,
      respondWith(result2) {
        override = result2;
      }
    });
    if (!root.dispatchEvent(request) || chart.chart !== root) return;
    const result = override === void 0 ? resolve(context) : override;
    if (result === false) event.preventDefault();
    if (!result || chart.chart !== root || Array.isArray(result) && !result.length || typeof root.showPopover !== "function") return;
    const menu = Array.isArray(result) ? actionMenu(root, result, context, request.ref) : result;
    const generated = !menu.parentNode;
    if (generated) {
      menu.popover = "auto";
      doc.body.append(menu);
    }
    if (!menu.isConnected || menu.popover !== "auto") {
      throw new TypeError('contextMenu requires a connected element with popover="auto"');
    }
    menu.style.position = "fixed";
    menu.style.margin = "0";
    menu.style.inset = "auto";
    menu.showPopover();
    if (!menu.matches(":popover-open")) {
      if (generated) menu.remove();
      return;
    }
    event.preventDefault();
    active = menu;
    const detail = { ...context, menu };
    menu.addEventListener("beforetoggle", () => {
      active = void 0;
      if (generated) menu.remove();
      root.dispatchEvent(Object.assign(createTriggeredEvent("orgchart:contextmenuclose", detail), { ref: request.ref }));
    }, { once: true });
    const position = trackMenuViewport(root, menu, event);
    position();
    if (generated) menu.querySelector("button:enabled")?.focus({ preventScroll: true });
    root.dispatchEvent(Object.assign(createTriggeredEvent("orgchart:contextmenuopen", detail), { ref: request.ref }));
    if (active === menu) position();
  }
  const capture = chart.rendererView?.browser.captureMenu ?? false;
  container.addEventListener("contextmenu", open, capture);
  chart.disposeContextMenu = () => {
    container.removeEventListener("contextmenu", open, capture);
    active?.hidePopover();
  };
}
var init_ContextMenu = __esm({
  "src/interactions/ContextMenu.ts"() {
    "use strict";
    init_Elements();
    init_NodeRef();
    init_CanvasView();
  }
});

// src/models/DropPolicy.ts
function allowsDrop(options, source, parent, target) {
  return !options.canDrop || options.canDrop(dropSnapshots(source, parent ?? null, target));
}
function dropSnapshots(source, parent, target) {
  return { draggedData: snapshotOf(source), parentData: parent ? snapshotOf(parent) : null, targetData: snapshotOf(target) };
}
var init_DropPolicy = __esm({
  "src/models/DropPolicy.ts"() {
    "use strict";
    init_Hierarchy();
  }
});

// src/models/FamilyModel.ts
function insertFamily(rows, path, relation, data, key, position) {
  const node = path[path.length - 1];
  const owner = relation === "children" ? node : path[path.length - 2];
  const siblings = owner ? owner.children ?? [] : rows;
  if (siblings.length && !isFamilySource(siblings)) throw new TypeError("Expected grouped family rows");
  const groups = cloneDatasource(data).map((item) => Array.isArray(item) ? item : [item]);
  familyRows(groups, path.length + Number(relation === "children"), owner?.[key], key);
  const index = position ? siblings.findIndex((group) => Array.isArray(group) && group.includes(node)) : siblings.length;
  if (index < 0) throw new RangeError("Expected a family group anchor");
  const next = siblings.length && isFamilySource(siblings) ? siblings : [];
  next.splice(index + Number(position === "after"), 0, ...groups);
  if (owner) owner.children = next;
  return { owner, groups };
}
function removeFamilyMember(rows, member) {
  const location = findDataLocation(rows, member);
  if (!location) throw new RangeError("Expected a family member");
  detachFamilyMember(location);
  return location;
}
function moveFamilyGroup(from, to, target, position) {
  const [group] = from.groups.splice(from.index, 1);
  if (position) {
    const at2 = to.index + Number(position === "after") - Number(from.index < to.index);
    from.groups.splice(at2, 0, group);
  } else {
    if (from.parent && !from.groups.length) delete from.parent.children;
    const children2 = target.children;
    if (children2 && isFamilySource(children2)) children2.push(group);
    else target.children = [group];
  }
}
function familyVisibility(rows, visibility = treeVisibility()) {
  const { path, hiddenPeers } = visibility;
  function generation(node) {
    const location = findDataLocation(rows, node);
    if (!location) throw new RangeError("Expected a family member");
    const groups = location.parent?.children ?? rows;
    if (!isFamilySource(groups)) throw new TypeError("Expected grouped family rows");
    return { groups, index: location.outerIndex, parent: location.parent };
  }
  function top() {
    return path[path.length - 1] ?? rows.find((group) => !hiddenPeers.has(group[0]))?.[0] ?? rows[0][0];
  }
  function peers(node) {
    const { groups, index } = generation(node);
    return groups.filter((_, i) => i !== index);
  }
  function sideVisible(node, left) {
    const { groups, index } = generation(node);
    const neighbor = groups[index + (left ? -1 : 1)];
    return neighbor && !hiddenPeers.has(neighbor[0]) && !(path.length && groups[index].includes(top()));
  }
  function change(node, relation, hide, direction) {
    const { groups, index, parent } = generation(node);
    const atTop = path.length > 0 && groups[index].includes(top());
    if (relation === "parent" && (!parent || hide === atTop)) return;
    if (relation === "siblings" && hide && atTop) return;
    if (relation === "siblings" || hide) {
      groups.forEach((group, i) => {
        if (i === index || direction === "left" && i > index || direction === "right" && i < index) return;
        for (const member of group) {
          if (hide) hiddenPeers.add(member);
          else hiddenPeers.delete(member);
        }
      });
    }
    if (relation === "parent" && hide) {
      path.length = 0;
      path.push(node);
      for (let owner = parent; owner; owner = generation(owner).parent) {
        path.unshift(owner);
        if (generation(owner).parent) for (const group of peers(owner)) for (const peer of group) hiddenPeers.add(peer);
      }
    } else if (!hide && atTop) {
      path.pop();
      if (path.length === 1) path.length = 0;
    }
  }
  function removed(member, location) {
    if (path.includes(member)) path.length = 0;
    const remaining = location.parent ? location.parent.children : rows;
    if (remaining?.length && isFamilySource(remaining) && remaining.every((group) => hiddenPeers.has(group[0]))) {
      for (const group of remaining) for (const peer of group) hiddenPeers.delete(peer);
    }
  }
  return { visibility, generation, top, peers, sideVisible, change, removed };
}
var init_FamilyModel = __esm({
  "src/models/FamilyModel.ts"() {
    "use strict";
    init_TreeData();
  }
});

// src/models/TreeModel.ts
function createTreeModel(source, collapsed = /* @__PURE__ */ new WeakMap(), family, visibility) {
  const paths = /* @__PURE__ */ new Map();
  const blockSize = 256;
  const ranges = /* @__PURE__ */ new WeakMap();
  const groupsView = family && familyVisibility(family, visibility);
  function root() {
    if (family) return family[0][0];
    return source.root();
  }
  function replaceRoot(data) {
    paths.clear();
    source.replaceRoot(data);
  }
  function locate(id) {
    const key = String(id);
    const cached = typeof id !== "object" && paths.get(key);
    if (cached) return cached;
    const path = [];
    const field = source.nodeId;
    function scan(children2) {
      let blocks = ranges.get(children2);
      if (!blocks) ranges.set(children2, blocks = []);
      for (let start = 0; start < children2.length; start += blockSize) {
        const index = start / blockSize;
        const range = blocks[index];
        if (range && (key < range.min || key > range.max)) continue;
        const end = Math.min(start + blockSize, children2.length);
        let min, max = "", leafOnly = range === void 0;
        for (let i = start; i < end; i++) {
          const child = children2[i];
          if (child.children?.length) {
            leafOnly = false;
            if (visit(child)) return true;
            continue;
          }
          const value = child[field];
          if (value == null) continue;
          const id2 = String(value);
          if (id2 === key) {
            path.push(child);
            return true;
          }
          if (leafOnly) {
            if (min === void 0 || id2 < min) min = id2;
            if (id2 > max) max = id2;
          }
        }
        if (range === void 0) blocks[index] = leafOnly && min !== void 0 ? { min, max } : null;
      }
      return false;
    }
    function visit(node) {
      path.push(node);
      const value = node[field];
      if (typeof id === "object" ? node === id : value != null && String(value) === key) return true;
      if (node.children?.length) {
        const children2 = family ? node.children.flat() : childrenOfNode(node);
        if (!family && typeof id !== "object" && source.copyOnWrite && children2.length >= blockSize ? scan(children2) : children2.some(visit)) return true;
      }
      path.pop();
      return false;
    }
    if (!(family ? family.some((group) => group.some(visit)) : visit(root()))) throw new RangeError(`Node ID not found: ${key}`);
    if (source.copyOnWrite && typeof id !== "object") {
      if (paths.size >= 512) paths.clear();
      paths.set(key, path);
    }
    return path;
  }
  function related(id, relation) {
    const path = locate(id);
    const node = path[path.length - 1], parent = path[path.length - 2];
    if (relation === "parent") return parent ? [parent] : [];
    if (family) {
      if (relation === "children") return node.children?.flat() ?? [];
      const groups = parent ? parent.children : family;
      return groups?.flat().filter((peer) => peer !== node) ?? [];
    }
    if (relation === "children") return childrenOfNode(node);
    return parent ? childrenOfNode(parent).filter((child) => child !== node) : [];
  }
  function isClosed(node, level, compact = false) {
    return collapsed.get(node) ?? (compact || node.collapsed === true || level >= source.visibleLevel);
  }
  function change(target, mutate) {
    const path = locate(target);
    const node = path[path.length - 1];
    if (!source.copyOnWrite) {
      mutate(node);
      return node;
    }
    const draft = { ...node };
    mutate(draft);
    commit(path, draft);
    return draft;
  }
  function commit(path, replacement) {
    const target = path[path.length - 1];
    if (!replacement && target === root()) {
      source.emptied();
      return;
    }
    const copies = /* @__PURE__ */ new Map();
    if (replacement) copies.set(target, replacement);
    for (let i = path.length - 2; i >= 0; i--) {
      const parent = path[i], child = path[i + 1];
      const next = childrenOfNode(parent).slice();
      const index = next.indexOf(child);
      const updated = copies.get(child);
      const copy = { ...parent };
      copy.children = next;
      if (updated) next[index] = updated;
      else detach(copy, child);
      copies.set(parent, copy);
    }
    publish(copies, replacement ? void 0 : target);
  }
  function publish(copies, removed) {
    for (const [node, copy] of copies) {
      const closed = collapsed.get(node);
      if (closed !== void 0) collapsed.set(copy, closed);
    }
    replaceRoot(copies.get(root()));
    source.changed(copies, removed);
  }
  function planFamilyMove(node, target, position) {
    if (!groupsView || !family) return;
    const from = groupsView.generation(node);
    const group = from.groups[from.index];
    const { path, hiddenPeers } = groupsView.visibility;
    if (group.includes(path[path.length - 1]) || findDataLocation(group, target)) return;
    const to = groupsView.generation(target);
    if (position ? from.groups !== to.groups : from.parent === target) return;
    const commit2 = () => {
      if (from.groups[from.index] !== group || !to.groups[to.index]?.includes(target) || !findDataLocation(family, target) || findDataLocation(group, target)) return;
      moveFamilyGroup(from, to, target, position);
      if (!position) {
        collapsed.set(target, false);
        if (from.groups.every((row) => hiddenPeers.has(row[0]))) {
          for (const row of from.groups) for (const member of row) hiddenPeers.delete(member);
        }
        for (const member of group) delete member.parentId;
        familyRows([group], Number(target.level) + 1, target[source.nodeId], source.nodeId);
        if (from.parent) source.childrenChanged(from.parent);
        source.childrenChanged(target);
      }
      paths.clear();
      return true;
    };
    return { group, parent: from.parent, commit: commit2 };
  }
  function move(from, to, position) {
    const node = from[from.length - 1], parent = from[from.length - 2];
    const target = to[to.length - 1];
    if (!parent || to.includes(node) || from[0] !== root() || to[0] !== root()) return;
    if (position && parent !== to[to.length - 2]) return;
    if (!source.copyOnWrite) {
      detach(parent, node);
      insertChildren(position ? parent : target, [node], target, position);
      if (!position) node.parentId = target[source.nodeId];
      return;
    }
    const copies = /* @__PURE__ */ new Map();
    function draft(path, count) {
      let previous;
      for (let i = 0; i < count; i++) {
        const original = path[i];
        let copy = copies.get(original);
        if (!copy) {
          copy = { ...original, children: childrenOfNode(original).slice() };
          copies.set(original, copy);
          if (previous) {
            const children2 = childrenOfNode(previous);
            children2[children2.indexOf(original)] = copy;
          }
        }
        previous = copy;
      }
      return copies.get(path[count - 1]);
    }
    const origin = draft(from, from.length - 1);
    const destination = position ? origin : draft(to, to.length);
    detach(origin, node);
    insertChildren(destination, [node], target, position);
    publish(copies);
  }
  function update(target, patch) {
    return change(target, (draft) => source.applyPatch(draft, patch));
  }
  function insertChildren(draft, entries, anchor, position) {
    if (isFamilySource(entries) || entries.some(Array.isArray)) throw new TypeError("Expected an array of child nodes");
    if (!entries.length) return;
    const children2 = childrenOfNode(draft);
    const index = anchor && position ? children2.indexOf(anchor) + Number(position === "after") : children2.length;
    draft.children = [...children2.slice(0, index), ...entries, ...children2.slice(index)];
  }
  function wrapRoot(parent, siblings = []) {
    if (isFamilySource(siblings) || siblings.some(Array.isArray)) throw new TypeError("Expected an array of sibling nodes");
    const children2 = siblings.slice();
    children2.splice(Math.ceil(children2.length / 2), 0, root());
    parent.children = children2;
    replaceRoot(parent);
    source.changed(/* @__PURE__ */ new Map(), void 0, true);
  }
  function insert(id, relation, data, position) {
    const path = locate(id);
    const node = path[path.length - 1];
    if (position !== void 0 && (position !== "before" && position !== "after" || !Array.isArray(data))) {
      throw new TypeError('Expected addSiblings(anchor, nodes, "before" or "after")');
    }
    if (relation === "parent" && !Array.isArray(data) && (family || node !== root())) {
      const wrapper = cloneDatasource(data);
      wrapper.children = family ? [[node]] : [node];
      if (family) {
        const location = findDataLocation(family, node);
        if (!location?.list) throw new RangeError("Missing parent slot");
        familyRows([[wrapper]], path.length, location.parent?.[source.nodeId], source.nodeId);
        location.list[location.index] = wrapper;
        paths.clear();
        source.childrenChanged(node);
      } else if (source.copyOnWrite) {
        const owner = path[path.length - 2];
        const children2 = childrenOfNode(owner).slice();
        children2[children2.indexOf(node)] = wrapper;
        commit(path.slice(0, -1), { ...owner, children: children2 });
        source.childrenChanged(node);
      } else {
        const siblings = childrenOfNode(path[path.length - 2]);
        siblings[siblings.indexOf(node)] = wrapper;
        node.parentId = wrapper[source.nodeId];
      }
      return wrapper;
    }
    if (family) {
      if (!Array.isArray(data)) throw new TypeError("Expected grouped family rows");
      if (!data.length) return;
      const { owner, groups } = insertFamily(family, path, relation, data, source.nodeId, position);
      if (owner) source.childrenChanged(owner);
      paths.clear();
      return groups;
    }
    if (!Array.isArray(data)) {
      if (node !== root()) throw new RangeError("Expected a parent record for the root");
      const parent2 = cloneDatasource(data);
      wrapRoot(parent2, relation === "siblings" ? parent2.children : void 0);
      if (!source.copyOnWrite) node.parentId = parent2[source.nodeId];
      return parent2;
    }
    const entries = cloneDatasource(data);
    if (relation === "children") {
      change(id, (draft2) => insertChildren(draft2, entries));
      return entries;
    }
    const parent = path[path.length - 2];
    if (!parent) throw new RangeError("Sibling insertion requires a parent");
    if (isFamilySource(data) || data.some(Array.isArray)) throw new TypeError("Expected an array of sibling nodes");
    if (!data.length) return;
    const draft = source.copyOnWrite ? { ...parent, children: childrenOfNode(parent).slice() } : parent;
    insertChildren(draft, entries, node, position);
    if (source.copyOnWrite) commit(path.slice(0, -1), draft);
    return entries;
  }
  function detach(parent, target) {
    const children2 = childrenOfNode(parent);
    const index = children2.indexOf(target);
    if (index < 0) throw new RangeError("Node is not a child of this parent");
    children2.splice(index, 1);
    if (!children2.length) delete parent.children;
  }
  function remove(target) {
    if (family) {
      const path2 = typeof target === "object" ? [target] : locate(target);
      const member = path2[path2.length - 1];
      const location = removeFamilyMember(family, member);
      if (location.parent) source.childrenChanged(location.parent);
      groupsView?.removed(member, location);
      paths.clear();
      if (!family.length) return source.emptied();
      source.changed(/* @__PURE__ */ new Map(), member);
      return;
    }
    const path = locate(target);
    if (source.copyOnWrite) return commit(path);
    const parent = path[path.length - 2];
    if (parent) detach(parent, path[path.length - 1]);
    else source.emptied();
  }
  function restore(rows) {
    paths.clear();
    if (family && isFamilySource(rows)) {
      family.length = 0;
      for (const group of rows) family.push(group);
      familyRows(family, 1, void 0, source.nodeId);
    } else if (!family && !isFamilySource(rows) && rows.length === 1) replaceRoot(rows[0]);
    else throw new TypeError("History tree shape mismatch");
  }
  return { root, family, groupsView, planFamilyMove, replaceRoot, restore, locate, related, collapsed, isClosed, update, insert, remove, move };
}
var init_TreeModel = __esm({
  "src/models/TreeModel.ts"() {
    "use strict";
    init_FamilyModel();
    init_TreeData();
  }
});

// src/core/TreeAdapter.ts
function requireTree(chart) {
  chart.rendererView?.browser.requireElements("tree");
  if (chart.graph) throw new Error("This tree operation is not defined for graphs. Edit nodes/edges and call init({ data }) instead.");
}
function prepareNodeData(data, resetLayout = false) {
  if (Array.isArray(data)) {
    data.forEach((item) => prepareNodeData(item, resetLayout));
    return;
  }
  if (!isPlainObject(data)) return;
  let layout = nodeLayoutStore.get(data);
  if (!layout) {
    layout = {};
    for (const key of layoutKeys) {
      if (Object.prototype.hasOwnProperty.call(data, key)) layout[key] = data[key];
    }
    nodeLayoutStore.set(data, layout);
  }
  if (resetLayout) {
    delete layout.level;
    delete layout.parentId;
  }
  for (const key of layoutKeys) {
    if (Object.prototype.hasOwnProperty.call(layout, key)) data[key] = layout[key];
    else delete data[key];
  }
  if (Array.isArray(data.children)) data.children.forEach((child) => prepareNodeData(child, resetLayout));
}
function collectHierarchy(chart, node, includeNodeData) {
  const result = {
    id: node.id,
    ...includeNodeData ? getState(node, "nodeData") : {}
  };
  const children2 = chart.getChildren(node);
  if (children2.length) {
    result.children = children2.map((child) => collectHierarchy(chart, child, includeNodeData));
  }
  return result;
}
function createTreeModel2(chart, collapsed = /* @__PURE__ */ new WeakMap(), family, visibility, borrowed = false) {
  const { planFamilyMove, groupsView, ...model } = createTreeModel({
    get nodeId() {
      return chart.options.nodeId;
    },
    get visibleLevel() {
      return chart.options.visibleLevel;
    },
    copyOnWrite: borrowed,
    root() {
      const data = chart.datasource;
      if (Array.isArray(data) || chart.graph) throw new TypeError("Expected a single tree");
      return data;
    },
    replaceRoot(data) {
      chart.datasource = chart.opts.data = chart.options.data = data;
      if (chart.chart) setState(chart.chart, "datasource", data);
    },
    applyPatch,
    changed(copies, removed, newRoot) {
      const state = chart.interaction;
      if (state.selected) state.select(copies.get(state.selected) ?? state.selected);
      if (removed && state.selected && findDataLocation(removed, state.selected)) state.select();
      chart.rendererView?.stageMutation({ kind: "transfer", copies, removed, newRoot });
    },
    childrenChanged: (node) => chart.rendererView?.stageMutation({ kind: "invalidate", node }),
    emptied: () => chart.destroy()
  }, collapsed, family, visibility);
  function recordCollapse(element, hidden) {
    const data = getState(element, "sourceData");
    if (isPlainObject(data)) collapsed.set(data, hidden);
  }
  function familyDrop(source, target, position, element = (node) => chart.nodeIndex.get(node)) {
    if (!groupsView || !family) return;
    const move = planFamilyMove(source, target, position);
    if (!move) return;
    const opts = chart.options;
    for (const member of move.group) {
      if (!allowsDrop(opts, member, move.parent, target)) return;
      if (opts.dropCriteria) {
        const card = element(member), zone = element(target);
        const parent = move.parent && element(move.parent);
        if (!card || !zone || !opts.dropCriteria(card, parent ?? null, zone)) return;
      }
    }
    return move.commit;
  }
  return { ...model, groupsView, familyDrop, recordCollapse };
}
var nodeLayoutStore, layoutKeys;
var init_TreeAdapter = __esm({
  "src/core/TreeAdapter.ts"() {
    "use strict";
    init_Changes();
    init_Elements();
    init_DropPolicy();
    init_TreeData();
    init_TreeModel();
    nodeLayoutStore = /* @__PURE__ */ new WeakMap();
    layoutKeys = ["compact", "associatedCompact", "vertical", "level", "parentId"];
  }
});

// src/models/LayoutRules.ts
function compactColumns(count) {
  return Math.floor(Math.sqrt(count + 1));
}
function usesCompactLayout(data, options, level, compact = !!data.compact) {
  return compact && !data.hybrid && !data.vertical && !(options.verticalLevel && level + 1 >= options.verticalLevel);
}
function familyColumns(count, vertical, compact) {
  return vertical ? 1 : compact ? Math.ceil(Math.sqrt(count)) : count;
}
function compactRule(options) {
  return (node, level, inherited, parent) => {
    if (!node.children?.length) return false;
    const enabled = inherited || !!node.compact || options.compact === true || typeof options.compact === "function" && options.compact({ ...node, level, parentId: parent?.[options.nodeId] });
    return usesCompactLayout(node, options, level, enabled);
  };
}
var init_LayoutRules = __esm({
  "src/models/LayoutRules.ts"() {
    "use strict";
  }
});

// src/renderers/DOMViewport.ts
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
  currentTransform = chartElement.ownerDocument.defaultView?.getComputedStyle(chartElement).transform || chartElement.style.transform || "none";
  if (currentTransform && currentTransform !== "none") {
    if (currentTransform.indexOf("matrix3d(") === 0) {
      matrixValues = currentTransform.slice(9, -1).split(",").map(function(value) {
        return parseFloat(value.trim());
      });
      currentScale = Math.hypot(matrixValues[0], matrixValues[1], matrixValues[2]) || 1;
      currentTranslateX = matrixValues[12] || 0;
      currentTranslateY = matrixValues[13] || 0;
    } else if (currentTransform.indexOf("matrix(") === 0) {
      matrixValues = currentTransform.slice(7, -1).split(",").map(function(value) {
        return parseFloat(value.trim());
      });
      currentScale = Math.hypot(matrixValues[0], matrixValues[1]) || 1;
      currentTranslateX = matrixValues[4] || 0;
      currentTranslateY = matrixValues[5] || 0;
    } else if (currentTransform.indexOf("scale3d(") === 0) {
      matrixValues = currentTransform.slice(8, -1).split(",").map(function(value) {
        return parseFloat(value.trim());
      });
      currentScale = Math.abs(matrixValues[0]) || 1;
      matrixValues = [matrixValues[0], 0, 0, 0, 0, matrixValues[1], 0, 0, 0, 0, matrixValues[2], 0, 0, 0, 0, 1];
    } else if (currentTransform.indexOf("scale(") === 0) {
      matrixValues = currentTransform.slice(6, -1).split(",").map(function(value) {
        return parseFloat(value.trim());
      });
      currentScale = Math.abs(matrixValues[0]) || 1;
      matrixValues = [matrixValues[0], 0, 0, matrixValues[1] === void 0 ? matrixValues[0] : matrixValues[1], 0, 0];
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
  linearIndexes.forEach(function(index) {
    matrixValues[index] *= scaleRatio;
  });
  matrixValues[is3d ? 12 : 4] = translateX;
  matrixValues[is3d ? 13 : 5] = translateY;
  chartElement.style.transformOrigin = "0 0";
  chartElement.style.transform = (is3d ? "matrix3d(" : "matrix(") + matrixValues.join(", ") + ")";
}
function cardRect(node) {
  const face = node.matches(".compact.looseMode") && node.querySelector(":scope > .title");
  return (face || node).getBoundingClientRect();
}
var init_DOMViewport = __esm({
  "src/renderers/DOMViewport.ts"() {
    "use strict";
  }
});

// src/core/Commands.ts
function structure(chart, target, action, data, position) {
  if (chart.graph) throw new Error("This tree operation is not defined for graphs. Edit nodes/edges and call init({ data }) instead.");
  const model = chart.tree;
  if (!model) throw new Error("Node editing requires an initialized tree");
  const path = model.locate(target);
  const node = path[path.length - 1];
  if (action === "remove" && chart.childLoads?.size) {
    for (const pending2 of chart.childLoads.keys()) {
      if (model.locate(pending2).includes(node)) chart.cancelLoad(pending2);
    }
  }
  treeEdit(chart, action, target, () => {
    if (action === "remove") {
      model.remove(target);
      chart.rendererView?.stageMutation({ kind: "structure", action, target: node });
    } else {
      if (!data) throw new TypeError("Missing insertion data");
      const inserted = model.insert(target, action, data, position);
      if (inserted) chart.rendererView?.stageMutation({ kind: "structure", action, target: node, inserted, position });
    }
  }, position);
}
function updateFields(chart, id, record2, patch) {
  return editFields(chart, () => {
    const draft = applyPatch({ ...record2 }, patch);
    const commit = chart.rendererView?.stageMutation({ kind: "fields", id, draft, patch });
    const data = chart.tree ? chart.tree.update(id, patch) : applyPatch(record2, patch);
    commit?.(data);
    return data;
  }, id, patch);
}
function moveTree(chart, from, to, position, familyCommit) {
  treeEdit(chart, "move", from[from.length - 1], () => {
    if (familyCommit) familyCommit();
    else {
      if (!chart.tree) throw new Error("Expected a tree");
      chart.tree.move(from, to, position);
    }
    chart.rendererView?.stageMutation({ kind: "move", node: from[from.length - 1], target: to[to.length - 1], position });
  });
}
function moveGraph(chart, origins, dx, dy) {
  recordPositions(chart, origins.keys());
  for (const [vertex, [x, y]] of origins) vertex.data.graphPosition = { x: x + dx, y: y + dy };
  publishChanges(chart, Array.from(origins.keys(), (v) => ({ kind: "move", id: String(v.data[chart.options.nodeId]) })));
}
var init_Commands = __esm({
  "src/core/Commands.ts"() {
    "use strict";
    init_History();
    init_Changes();
  }
});

// src/interactions/DragDrop.ts
function siblingUnit(node) {
  const parent = node.parentElement;
  return parent?.matches(".node") ? node : parent?.matches(".hierarchy:not(.spouse)") ? parent : null;
}
function sortablePair(source, target) {
  const unit = siblingUnit(source);
  return source !== target && !!unit && unit.parentElement === siblingUnit(target)?.parentElement;
}
function sortAxis(chart, target) {
  const verticalList = !!target.closest(".nodes.vertical");
  const dir = chart.options.direction;
  const rotated = dir === "l2r" || dir === "r2l";
  return { verticalList, screenY: verticalList !== rotated, reverse: dir === "b2t" || dir === "r2l" && verticalList };
}
function dropIntent(chart, target, point) {
  const source = getState(chart.chart, "dragged");
  if (!target.classList.contains("allowedDrop") || target.closest(".orgchart") !== chart.chart) return null;
  const inside = chart.options.draggable ? { marker: "inside" } : null;
  if (!source) return null;
  const { verticalList, screenY, reverse } = sortAxis(chart, target);
  const r = target.getBoundingClientRect();
  const coord = screenY ? point.clientY : point.clientX;
  const size = screenY ? r.height : r.width;
  if (coord === void 0 || !size) return inside;
  const siblings = chart.tree?.family ? chart.getParent(source) === chart.getParent(target) : sortablePair(source, target);
  return resolveDrop(
    (coord - (screenY ? r.top : r.left)) / size,
    chart.options.draggable,
    siblings,
    verticalList,
    reverse
  );
}
function resolveDrop(fraction, draggable, siblings, verticalList, reverse = false) {
  if (draggable && fraction > 0.25 && fraction < 0.75) return { marker: "inside", position: void 0 };
  if (!siblings) return null;
  const before = fraction < 0.5 !== reverse;
  return {
    position: before ? "before" : "after",
    marker: verticalList ? before ? "top" : "bottom" : before ? "left" : "right"
  };
}
function markDrop(chart, target, marker) {
  const previous = getState(chart.chart, "dropMarker");
  if (previous !== target || !marker) previous?.removeAttribute("data-oc-drop");
  if (target && marker) target.setAttribute("data-oc-drop", marker);
  setState(chart.chart, "dropMarker", marker ? target : null);
}
function gapTarget(chart, element, point) {
  const source = getState(chart.chart, "dragged");
  const layer = source && siblingUnit(source)?.parentElement;
  if (!source || !layer || element !== layer && element.parentElement !== layer) return null;
  const { screenY } = sortAxis(chart, source);
  const along = screenY ? point.clientY : point.clientX;
  const across = screenY ? point.clientX : point.clientY;
  let prev = null, next = null;
  let left = Infinity, right = Infinity;
  for (const peer of [source, ...chart.getSiblings(source)]) {
    const r = peer.getBoundingClientRect();
    if (!r.width || !r.height || across < (screenY ? r.left : r.top) || across > (screenY ? r.right : r.bottom)) continue;
    const a = along - (screenY ? r.bottom : r.right);
    const b = (screenY ? r.top : r.left) - along;
    if (a < 0 && b < 0) return null;
    if (a >= 0 && a < left) {
      prev = peer;
      left = a;
    }
    if (b >= 0 && b < right) {
      next = peer;
      right = b;
    }
  }
  if (!prev || !next) return null;
  return prev === source || next !== source && right < left ? next : prev;
}
function moveSibling(chart, source, target, position) {
  if (!sortablePair(source, target)) return;
  const unit = siblingUnit(source);
  const anchor = siblingUnit(target);
  anchor.parentNode.insertBefore(unit, position === "before" ? anchor : anchor.nextSibling);
  chart.refreshNodeControls(chart.getParent(target));
}
function insertSiblings(chart, node, data, position) {
  const record2 = getState(node, "sourceData");
  const location = findDataLocation(chart.datasource, record2);
  if (!location?.list || chart.nodeIndex.get(record2) !== node || !chart.chart.contains(node)) {
    throw new RangeError("Positioned insertion requires a sibling list in this chart");
  }
  if (!data.length) return;
  const grouped = !!location.outerList;
  if (!grouped && data.some(Array.isArray)) throw new TypeError("Expected an array of sibling nodes");
  const entries = grouped ? data.map((item) => Array.isArray(item) ? item : [item]) : data;
  const list = location.outerList || location.list;
  const groupAnchor = grouped ? location.list[position === "before" ? 0 : location.list.length - 1] : record2;
  const anchorNode = chart.nodeIndex.get(groupAnchor);
  const anchor = anchorNode?.parentElement?.matches(".node") ? anchorNode : anchorNode?.parentElement;
  if (!anchor?.parentElement) throw new RangeError("Sibling anchor is no longer rendered");
  const staging = node.ownerDocument.createElement("li");
  const stageNode = staging.appendChild(node.ownerDocument.createElement("div"));
  const parent = location.parent;
  const parentNode = parent ? chart.nodeIndex.get(parent) : null;
  prepareNodeData(entries);
  if (parent) {
    const parentId = parent[chart.options.nodeId];
    if (parentId !== void 0) entries.flat().forEach((child) => {
      child.parentId = parentId;
    });
    chart.buildInferiorNodes(staging, stageNode, { ...parent, children: entries }, record2.level - 1);
  } else {
    chart.buildHierarchy(staging, entries);
  }
  const container = parent ? staging.querySelector(":scope > .nodes") || stageNode : staging;
  if (!parent) stageNode.remove();
  const fragment = node.ownerDocument.createDocumentFragment();
  fragment.append(...Array.from(container.children));
  anchor.parentElement.insertBefore(fragment, position === "before" ? anchor : anchor.nextSibling);
  for (const child of entries.flat()) {
    chart.nodeIndex.get(child)?.classList.toggle("slide-up", node.classList.contains("slide-up"));
  }
  if (parentNode?.classList.contains("compact")) {
    parentNode.style.gridTemplateColumns = `repeat(${compactColumns(list.length)}, auto)`;
    const layer = getChildNodesContainer(parentNode);
    if (layer && isStyledElement(layer)) layer.style.setProperty("--compact-columns", String(Math.ceil(Math.sqrt(list.length))));
  }
  chart.handleCompactNodes();
  chart.refreshNodeControls(parentNode);
}
var dragDropMethods, externalDropMethods;
var init_DragDrop = __esm({
  "src/interactions/DragDrop.ts"() {
    "use strict";
    init_Elements();
    init_NodeRef();
    init_Options();
    init_DropPolicy();
    init_LayoutRules();
    init_TreeData();
    init_TreeAdapter();
    init_DOMViewport();
    init_Commands();
    dragDropMethods = {
      createGhostNode: function(event) {
        const nativeEvent = nativeOf(event);
        const sourceNodeEl = event.sourceNode || getElement(nativeEvent.target);
        const chartElement = sourceNodeEl && typeof sourceNodeEl.closest === "function" ? sourceNodeEl.closest(".orgchart") : null;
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
        if (!getDocument().querySelector(".ghost-node")) {
          ghostNodeEl = getDocument().createElementNS("http://www.w3.org/2000/svg", "svg");
          if (!ghostNodeEl.classList) return;
          ghostNodeEl.classList.add("ghost-node");
          nodeCoverEl = getDocument().createElementNS("http://www.w3.org/2000/svg", "rect");
          ghostNodeEl.appendChild(nodeCoverEl);
          chartElement.appendChild(ghostNodeEl);
        } else {
          ghostNodeEl = chartElement.querySelector(".ghost-node");
          nodeCoverEl = ghostNodeEl ? ghostNodeEl.firstElementChild : null;
        }
        if (!ghostNodeEl || !nodeCoverEl) {
          return;
        }
        sourceRect = sourceNodeEl.getBoundingClientRect();
        isVerticalChartDirection = opts.direction === "t2b" || opts.direction === "b2t";
        scaleFactor = getChartTransform(chartElement).scale;
        ghostNodeEl.setAttribute("width", String(isVerticalChartDirection ? sourceRect.width : sourceRect.height));
        ghostNodeEl.setAttribute("height", String(isVerticalChartDirection ? sourceRect.height : sourceRect.width));
        nodeCoverEl.setAttribute("x", String(5 * scaleFactor));
        nodeCoverEl.setAttribute("y", String(5 * scaleFactor));
        nodeCoverEl.setAttribute("width", String(120 * scaleFactor));
        nodeCoverEl.setAttribute("height", String(40 * scaleFactor));
        nodeCoverEl.setAttribute("rx", String(4 * scaleFactor));
        nodeCoverEl.setAttribute("ry", String(4 * scaleFactor));
        nodeCoverEl.setAttribute("stroke-width", String(1 * scaleFactor));
        let xOffset = origEvent.offsetX * scaleFactor;
        let yOffset = origEvent.offsetY * scaleFactor;
        if (opts.direction === "l2r") {
          xOffset = origEvent.offsetY * scaleFactor;
          yOffset = origEvent.offsetX * scaleFactor;
        } else if (opts.direction === "r2l") {
          xOffset = sourceRect.width - origEvent.offsetY * scaleFactor;
          yOffset = origEvent.offsetX * scaleFactor;
        } else if (opts.direction === "b2t") {
          xOffset = sourceRect.width - origEvent.offsetX * scaleFactor;
          yOffset = sourceRect.height - origEvent.offsetY * scaleFactor;
        }
        if (isFirefox) {
          nodeCoverEl.setAttribute("fill", "rgb(255, 255, 255)");
          nodeCoverEl.setAttribute("stroke", "rgb(191, 0, 0)");
          const ghostNodeImageEl = getDocument().createElement("img");
          ghostNodeImageEl.src = "data:image/svg+xml;utf8," + new XMLSerializer().serializeToString(ghostNodeEl);
          origEvent.dataTransfer.setDragImage(ghostNodeImageEl, xOffset, yOffset);
        } else {
          if (origEvent.dataTransfer.setDragImage)
            origEvent.dataTransfer.setDragImage(ghostNodeEl, xOffset, yOffset);
        }
      },
      // get the level amount of a hierachy
      getUpperLevel: function(nodeEl) {
        const nodeElement = getElement(nodeEl);
        let currentElement;
        let levelCount = 0;
        if (!nodeElement || !nodeElement.matches(".node")) {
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
      getLowerLevel: function(nodeEl) {
        const nodeElement = getElement(nodeEl);
        let levelCount = 1;
        let currentLevelNodes;
        if (!nodeElement || !nodeElement.matches(".node")) {
          return 0;
        }
        currentLevelNodes = this.getChildren(nodeElement);
        while (currentLevelNodes.length) {
          const nextLevelNodes = [];
          levelCount += 1;
          currentLevelNodes.forEach(function(childNodeEl) {
            Array.prototype.push.apply(nextLevelNodes, this.getChildren(childNodeEl));
          }, this);
          currentLevelNodes = nextLevelNodes;
        }
        return levelCount;
      },
      // get nodes in level order traversal
      getLevelOrderNodes: function(rootEl) {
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
          levelNodeElements.forEach(function(node) {
            Array.prototype.push.apply(pendingNodeElements, this.getChildren(node));
          }, this);
          nodesByLevel.push(levelNodeElements);
        }
        return nodesByLevel;
      },
      //
      filterAllowedDropNodes: function(draggedEl) {
        const draggedNodeEl = getElement(draggedEl);
        const opts = this.options;
        const chartElement = this.chart;
        if (!chartElement) {
          return;
        }
        const draggableHostEl = draggedNodeEl?.closest?.("[draggable]");
        const draggedRoot = draggableHostEl?.classList.contains("node") ? draggedNodeEl?.closest(".node") : null;
        const draggedParentNodeEl = draggedNodeEl ? this.getParent(draggedNodeEl) : null;
        const pendingNodes = draggedRoot ? [draggedRoot] : [];
        const excludedNodeEls = /* @__PURE__ */ new Set();
        let currentNode;
        while ((currentNode = pendingNodes.pop()) !== void 0) {
          excludedNodeEls.add(currentNode);
          Array.prototype.push.apply(pendingNodes, this.getChildren(currentNode));
        }
        setState(chartElement, "dragged", draggedNodeEl);
        const source = draggedRoot && getState(draggedRoot, "sourceData");
        const parent = draggedParentNodeEl && getState(draggedParentNodeEl, "sourceData");
        const family = this.tree?.family ? this.tree : void 0;
        findAll(chartElement, ".node").forEach(function(node) {
          node.classList.remove("allowedDrop");
          if (family && source) {
            const target = getState(node, "sourceData");
            if (target && (opts.sortableSiblings && family.familyDrop(source, target, "before") || opts.draggable && family.familyDrop(source, target))) node.classList.add("allowedDrop");
            return;
          }
          if (!excludedNodeEls.has(node) && (!opts.sortableSiblings || opts.draggable || draggedRoot && sortablePair(draggedRoot, node))) {
            const target = getState(node, "sourceData");
            if (source && target && !allowsDrop(opts, source, parent, target)) return;
            if (opts.dropCriteria) {
              if (draggedNodeEl && opts.dropCriteria(draggedNodeEl, draggedParentNodeEl, node)) {
                node.classList.add("allowedDrop");
              }
            } else {
              node.classList.add("allowedDrop");
            }
          }
        });
      },
      //
      dragstartHandler: function(event) {
        const nativeEvent = nativeOf(event);
        const draggedNodeEl = event.draggedNode || getElement(nativeEvent.target);
        const chartElement = this.chart;
        const transformValue = chartElement ? chartElement.style.transform || getWindow().getComputedStyle(chartElement).transform || "none" : "none";
        if (!nativeEvent.dataTransfer || !draggedNodeEl) return;
        nativeEvent.dataTransfer.setData("text/html", "hack for firefox");
        if (transformValue !== "none") {
          this.createGhostNode({
            sourceNode: draggedNodeEl,
            originalEvent: nativeEvent
          });
        }
        this.filterAllowedDropNodes(draggedNodeEl);
      },
      //
      dragoverHandler: function(event) {
        const nativeEvent = nativeOf(event);
        const dropZoneEl = event.dropZone || getElement(nativeEvent.currentTarget);
        const sorting = this.options.sortableSiblings && getState(this.chart, "dragged")?.matches(".node");
        const intent = sorting && dropZoneEl ? dropIntent(this, dropZoneEl, nativeEvent) : null;
        if (sorting) markDrop(this, dropZoneEl, intent?.marker);
        if (!dropZoneEl?.classList.contains("allowedDrop") || sorting && !intent) {
          if (nativeEvent.dataTransfer) nativeEvent.dataTransfer.dropEffect = "none";
        } else {
          if (typeof nativeEvent.preventDefault === "function") {
            nativeEvent.preventDefault();
          }
        }
      },
      //
      dragendHandler: function() {
        const chartElement = this.chart;
        if (!chartElement) {
          return;
        }
        if (this.options.sortableSiblings) {
          markDrop(this);
          setState(chartElement, "dragged", null);
        }
        findAll(chartElement, ".allowedDrop").forEach(function(node) {
          node.classList.remove("allowedDrop");
        });
      },
      // when user drops the node, it will be removed from original parent node and be added to new parent node
      dropHandler: async function(event) {
        const nativeEvent = event.originalEvent || event;
        const chartElement = this.chart;
        const dropZoneEl = event.dropZone || getElement(nativeEvent.currentTarget);
        const draggedEl = chartElement ? getElement(getState(chartElement, "dragged")) : null;
        let draggedParentNodeEl;
        if (!draggedEl || !draggedEl.classList || !draggedEl.classList.contains("node")) {
          if (chartElement) {
            chartElement.dispatchEvent(createTriggeredEvent("otherdropped.orgchart", {
              "draggedItem": draggedEl,
              "dropZone": dropZoneEl
            }));
          }
          return;
        }
        if (!dropZoneEl || !dropZoneEl.classList || !dropZoneEl.classList.contains("allowedDrop")) {
          return;
        }
        draggedParentNodeEl = this.getParent(draggedEl);
        const intent = this.options.sortableSiblings ? dropIntent(this, dropZoneEl, nativeEvent) : null;
        if (this.options.sortableSiblings && !intent) return;
        const position = intent?.position;
        const dropEvent = createEventLike("nodedrop.orgchart");
        let commitFamily;
        if (chartElement) {
          const source = getState(draggedEl, "sourceData");
          const target = getState(dropZoneEl, "sourceData");
          const parent = draggedParentNodeEl && getState(draggedParentNodeEl, "sourceData");
          if (this.tree?.family) {
            commitFamily = this.tree.familyDrop(source, target, position);
            if (!commitFamily) return;
          } else if (source && target && !allowsDrop(this.options, source, parent, target)) return;
          const triggeredDropEvent = nodeDropEvent(this, source, parent, target, {
            ...source && target ? dropSnapshots(source, parent, target) : {},
            "draggedNode": draggedEl,
            "dragZone": draggedParentNodeEl,
            "dropZone": dropZoneEl,
            ...position ? { position } : {}
          });
          triggeredDropEvent.delegateTarget = chartElement;
          chartElement.dispatchEvent(triggeredDropEvent);
          dropEvent.defaultPrevented = triggeredDropEvent.defaultPrevented;
        }
        if (dropEvent.isDefaultPrevented()) {
          return;
        }
        if (this.options.sortableSiblings) this.dragendHandler();
        if (this.chart !== chartElement) return;
        const sourceData = getState(draggedEl, "sourceData");
        const targetData = getState(dropZoneEl, "sourceData");
        if (commitFamily) return moveTree(this, [sourceData], [targetData], position, commitFamily);
        if (!this.tree || !sourceData || !targetData) return;
        const from = this.tree.locate(sourceData), to = this.tree.locate(targetData);
        if (to.includes(sourceData)) return;
        moveTree(this, from, to, position);
      },
      //
      touchstartHandler: function(event) {
        const nativeEvent = nativeOf(event);
        if (this.touchHandled)
          return;
        if ("touches" in nativeEvent && nativeEvent.touches.length > 1)
          return;
        this.touchHandled = true;
        this.touchMoved = false;
        if (typeof nativeEvent.preventDefault === "function") {
          nativeEvent.preventDefault();
        }
      },
      //
      touchmoveHandler: function(event) {
        const nativeEvent = nativeOf(event);
        const draggedNodeEl = event.draggedNode || getElement(nativeEvent.currentTarget || nativeEvent.target);
        const chartElement = this.chart;
        let cachedDraggedNodeEl;
        let touchedElement;
        let candidateDropNodeEl;
        if (!this.touchHandled)
          return;
        if ("touches" in nativeEvent && nativeEvent.touches.length > 1)
          return;
        if (typeof nativeEvent.preventDefault === "function") {
          nativeEvent.preventDefault();
        }
        if (!this.touchMoved) {
          this.filterAllowedDropNodes(draggedNodeEl);
          cachedDraggedNodeEl = chartElement ? getElement(getState(chartElement, "dragged")) : null;
          if (!cachedDraggedNodeEl) {
            return;
          }
          this.touchDragImage = this.createDragImage(nativeEvent, cachedDraggedNodeEl);
        }
        this.touchMoved = true;
        this.moveDragImage(nativeEvent, this.touchDragImage ?? null);
        touchedElement = getDocument().elementFromPoint(nativeEvent.touches[0].clientX, nativeEvent.touches[0].clientY);
        candidateDropNodeEl = touchedElement && typeof touchedElement.closest === "function" ? touchedElement.closest("div.node") : null;
        if (this.options.sortableSiblings) {
          const point = nativeEvent.touches[0];
          candidateDropNodeEl = touchedElement && gapTarget(this, touchedElement, point) || candidateDropNodeEl;
          const intent = candidateDropNodeEl && dropIntent(this, candidateDropNodeEl, point);
          markDrop(this, candidateDropNodeEl, intent?.marker);
          if (!intent) candidateDropNodeEl = null;
        }
        if (candidateDropNodeEl && candidateDropNodeEl.classList && candidateDropNodeEl.classList.contains("allowedDrop")) {
          this.touchTargetNode = candidateDropNodeEl;
        } else {
          this.touchTargetNode = null;
        }
      },
      //
      touchendHandler: function(event) {
        const nativeEvent = nativeOf(event);
        let firstTouch;
        let targetEl;
        let fakeMouseClickEvent;
        if (!this.touchHandled) {
          return;
        }
        this.destroyDragImage();
        if (this.touchMoved) {
          if (this.touchTargetNode) {
            const point = this.options.sortableSiblings && nativeEvent.changedTouches?.[0];
            const syntheticDropEvent = { dropZone: this.touchTargetNode, ...point ? { clientX: point.clientX, clientY: point.clientY } : {} };
            this.dropHandler(syntheticDropEvent);
            this.touchTargetNode = null;
          }
          this.dragendHandler();
        } else {
          firstTouch = nativeEvent.changedTouches[0];
          targetEl = nativeEvent.target;
          fakeMouseClickEvent = new (getWindow()).MouseEvent("click", {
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
      createDragImage: function(event, sourceEl) {
        const clonePreview = function(element) {
          const clone = element.cloneNode(false);
          Array.from(element.childNodes).forEach(function(child) {
            if (isElementNode(child) && child.matches(".node, .nodes")) {
              return;
            }
            clone.appendChild(isElementNode(child) ? clonePreview(child) : child.cloneNode(true));
          });
          return clone;
        };
        const dragImageEl = clonePreview(sourceEl);
        this.copyStyle(sourceEl, dragImageEl);
        if (sourceEl.querySelector(":scope > .node, :scope > .nodes")) {
          const style = getWindow().getComputedStyle(sourceEl);
          const title = sourceEl.querySelector(":scope > .title");
          const content = sourceEl.querySelector(":scope > .content");
          const horizontalInset = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
          const verticalInset = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
          if (title) {
            dragImageEl.style.width = Math.max(title.offsetWidth, content ? content.offsetWidth : 0) + horizontalInset + "px";
            dragImageEl.style.height = title.offsetHeight + (content ? content.offsetHeight : 0) + verticalInset + "px";
            dragImageEl.style.display = "block";
          }
        }
        dragImageEl.style.top = dragImageEl.style.left = "-9999px";
        const sourceRect = sourceEl.getBoundingClientRect();
        const sourcePoint = this.getTouchPoint(event);
        this.touchDragImageOffset = { x: sourcePoint.x - sourceRect.left, y: sourcePoint.y - sourceRect.top };
        dragImageEl.style.opacity = "0.5";
        getDocument().body.appendChild(dragImageEl);
        return dragImageEl;
      },
      //
      destroyDragImage: function() {
        if (this.touchDragFrame !== void 0 && this.touchDragFrame !== null) {
          if (getWindow().cancelAnimationFrame) {
            getWindow().cancelAnimationFrame(this.touchDragFrame);
          } else {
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
      copyStyle: function(sourceEl, targetEl) {
        const badAttributes = ["id", "class", "style", "draggable"];
        badAttributes.forEach(function(attributeName) {
          targetEl.removeAttribute(attributeName);
        });
        if (sourceEl instanceof HTMLCanvasElement && targetEl instanceof HTMLCanvasElement) {
          const sourceCanvas = sourceEl;
          const targetCanvas = targetEl;
          targetCanvas.width = sourceCanvas.width;
          targetCanvas.height = sourceCanvas.height;
          targetCanvas.getContext("2d")?.drawImage(sourceCanvas, 0, 0);
        }
        const computedStyle = getWindow().getComputedStyle(sourceEl);
        [
          "display",
          "box-sizing",
          "position",
          "top",
          "left",
          "right",
          "bottom",
          "width",
          "height",
          "min-width",
          "max-width",
          "min-height",
          "max-height",
          "margin",
          "padding",
          "border",
          "border-radius",
          "background",
          "color",
          "font",
          "line-height",
          "text-align",
          "text-overflow",
          "white-space",
          "overflow",
          "opacity",
          "transform",
          "transform-origin",
          "grid-template-columns",
          "gap",
          "align-items",
          "justify-content",
          "box-shadow"
        ].forEach(function(property) {
          targetEl.style.setProperty(property, computedStyle.getPropertyValue(property));
        });
        targetEl.style.pointerEvents = "none";
        childrenOf(sourceEl).filter((child) => !child.matches(".node, .nodes")).forEach((child, index) => {
          const target = targetEl.children[index];
          if (target && isStyledElement(target)) this.copyStyle(child, target);
        });
      },
      //
      getTouchPoint: function(event) {
        const nativeEvent = nativeOf(event);
        const point = "touches" in nativeEvent ? nativeEvent.touches[0] : nativeEvent;
        return {
          x: point.clientX,
          y: point.clientY
        };
      },
      //
      moveDragImage: function(event, dragImageEl) {
        if (!event || !dragImageEl)
          return;
        const orgChartMaster = this;
        this.touchDragPoint = this.getTouchPoint(event);
        if (this.touchDragFrame !== void 0 && this.touchDragFrame !== null) {
          return;
        }
        const schedule = getWindow().requestAnimationFrame ? getWindow().requestAnimationFrame.bind(getWindow()) : function(callback) {
          return getWindow().setTimeout(callback, 0);
        };
        this.touchDragFrame = schedule(function() {
          orgChartMaster.touchDragFrame = null;
          const touchPoint = orgChartMaster.touchDragPoint;
          const dragImageStyle = dragImageEl.style;
          dragImageStyle.position = "fixed";
          dragImageStyle.pointerEvents = "none";
          dragImageStyle.zIndex = "999999";
          if (touchPoint && orgChartMaster.touchDragImageOffset) {
            dragImageStyle.left = "0";
            dragImageStyle.top = "0";
            dragImageStyle.transform = "translate(" + Math.round(touchPoint.x - orgChartMaster.touchDragImageOffset.x) + "px, " + Math.round(touchPoint.y - orgChartMaster.touchDragImageOffset.y) + "px)";
          }
        });
      },
      //
      bindDragDrop: function(nodeEl) {
        const nodeElement = getElement(nodeEl);
        if (!nodeElement) {
          return;
        }
        if (getState(nodeElement, "dragDropBound")) {
          return;
        }
        setState(nodeElement, "dragDropBound", true);
        const bind = (eventType, handler) => {
          nodeElement.addEventListener(eventType, (event) => {
            let node = isElementNode(event.target) ? event.target.closest(".node") : null;
            if (this.options.sortableSiblings && (eventType === "dragover" || eventType === "drop") && isElementNode(event.target) && "clientX" in event && "clientY" in event) {
              node = gapTarget(this, event.target, event) || node;
              if (!node) markDrop(this);
            }
            if (node && (!this.options.sortableSiblings || node.closest(".orgchart") === this.chart) && (nodeElement === this.chart || node === nodeElement)) {
              handler.call(this, { draggedNode: node, dropZone: node, originalEvent: event });
            }
          }, { passive: false });
        };
        bind("dragstart", this.dragstartHandler);
        bind("dragover", this.dragoverHandler);
        bind("dragend", this.dragendHandler);
        if (this.options.sortableSiblings) {
          nodeElement.addEventListener("dragleave", (event) => {
            const marked = getState(nodeElement, "dropMarker");
            if (marked && (!isElementNode(event.relatedTarget) || !marked.contains(event.relatedTarget))) markDrop(this);
          });
        }
        bind("drop", this.dropHandler);
        bind("touchstart", this.touchstartHandler);
        bind("touchmove", this.touchmoveHandler);
        bind("touchend", this.touchendHandler);
        bind("touchcancel", () => {
          this.destroyDragImage();
          this.touchHandled = false;
          this.touchTargetNode = null;
          this.dragendHandler();
        });
      }
      // create node
    };
    externalDropMethods = {
      hideDropZones: function() {
        const chartElement = this.chart;
        if (!chartElement) {
          return;
        }
        findAll(chartElement, ".allowedDrop").forEach(function(node) {
          node.classList.remove("allowedDrop");
        });
      },
      //
      showDropZones: function(draggedEl) {
        const draggedNodeEl = getElement(draggedEl);
        const chartElement = this.chart;
        if (!chartElement) {
          return;
        }
        findAll(chartElement, ".node").forEach(function(node) {
          node.classList.add("allowedDrop");
        });
        setState(chartElement, "dragged", draggedNodeEl);
      },
      //
      processExternalDrop: function(dropTargetEl, draggedEl) {
        const dropZoneEl = getElement(dropTargetEl);
        const droppedOnNodeEl = dropZoneEl && typeof dropZoneEl.closest === "function" ? dropZoneEl.closest(".node") : null;
        let draggedNodeEl;
        const chartElement = this.chart;
        if (draggedEl && chartElement) {
          draggedNodeEl = getElement(draggedEl);
          setState(chartElement, "dragged", draggedNodeEl);
        }
        if (!droppedOnNodeEl) {
          return;
        }
        droppedOnNodeEl.dispatchEvent(createTriggeredEvent("drop"));
      }
      //
    };
  }
});

// src/interactions/Viewport.ts
function wheelScale(event) {
  return 1 + (event.deltaY > 0 ? -0.2 : 0.2);
}
function scaleDomChart(chart, element, factor, anchor) {
  const opts = getState(element, "options");
  const transform = getChartTransform(element);
  const scale = clampValue(transform.scale * factor, opts.zoomoutLimit, opts.zoominLimit);
  if (scale === transform.scale) return;
  let { translateX, translateY } = transform;
  const before = element.getBoundingClientRect?.();
  const container = !anchor && chart.chartContainer?.getBoundingClientRect?.();
  if (container) anchor = { x: container.left + container.width / 2, y: container.top + container.height / 2 };
  applyChartTransform(element, transform, scale, translateX, translateY);
  if (anchor && before && typeof anchor.x === "number" && typeof anchor.y === "number" && transform.scale !== 0) {
    const ratio = scale / transform.scale;
    const after = element.getBoundingClientRect();
    translateX += anchor.x + (before.left - anchor.x) * ratio - after.left;
    translateY += anchor.y + (before.top - anchor.y) * ratio - after.top;
    applyChartTransform(element, transform, scale, translateX, translateY);
  }
  chart.scheduleMinimapUpdate();
}
var viewportMethods;
var init_Viewport = __esm({
  "src/interactions/Viewport.ts"() {
    "use strict";
    init_Elements();
    init_Options();
    init_CanvasView();
    init_DOMViewport();
    viewportMethods = {
      panStartHandler: function(e) {
        const orgChart = this;
        const nativeEvent = nativeOf(e);
        if ("button" in nativeEvent && nativeEvent.button === 2) return;
        const chartElement = getElement(e.chart || nativeEvent.currentTarget);
        const targetElement = isElementNode(nativeEvent.target) ? nativeEvent.target : null;
        if (!chartElement) {
          return;
        }
        this.panEndHandler({ chart: chartElement });
        if (targetElement && typeof targetElement.closest === "function" && targetElement.closest(".node, .oc-text-box") || "touches" in nativeEvent && nativeEvent.touches.length > 1) {
          setState(chartElement, "panning", false);
          return;
        } else {
          chartElement.style.cursor = "move";
          setState(chartElement, "panning", true);
        }
        const chartTransform = getChartTransform(chartElement);
        const point = "targetTouches" in nativeEvent ? nativeEvent.targetTouches[0] : nativeEvent;
        const startX = typeof point.pageX === "number" ? point.pageX : point.clientX;
        const startY = typeof point.pageY === "number" ? point.pageY : point.clientY;
        const beforeRect = chartElement.getBoundingClientRect();
        applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX, chartTransform.translateY);
        const afterRect = chartElement.getBoundingClientRect();
        chartTransform.translateX += beforeRect.left - afterRect.left;
        chartTransform.translateY += beforeRect.top - afterRect.top;
        applyChartTransform(chartElement, chartTransform, chartTransform.scale, chartTransform.translateX, chartTransform.translateY);
        const panMoveHandler = function(event) {
          if (!getState(chartElement, "panning") || "targetTouches" in event && event.targetTouches.length !== 1) {
            return;
          }
          const currentPoint = "targetTouches" in event ? event.targetTouches[0] : event;
          const currentX = typeof currentPoint.pageX === "number" ? currentPoint.pageX : currentPoint.clientX;
          const currentY = typeof currentPoint.pageY === "number" ? currentPoint.pageY : currentPoint.clientY;
          applyChartTransform(
            chartElement,
            chartTransform,
            chartTransform.scale,
            chartTransform.translateX + currentX - startX,
            chartTransform.translateY + currentY - startY
          );
          orgChart.scheduleMinimapUpdate();
        };
        setState(chartElement, "panMoveHandler", panMoveHandler);
        chartElement.addEventListener("mousemove", panMoveHandler);
        chartElement.addEventListener("touchmove", panMoveHandler);
      },
      //
      panEndHandler: function(e) {
        const nativeEvent = e.originalEvent || e;
        const chartElement = getElement(e.chart || nativeEvent.chart || nativeEvent.currentTarget);
        let panMoveHandler;
        if (!chartElement) {
          return;
        }
        if (getState(chartElement, "panning") || getState(chartElement, "panMoveHandler")) {
          panMoveHandler = getState(chartElement, "panMoveHandler");
          setState(chartElement, "panning", false);
          chartElement.style.cursor = "default";
          if (panMoveHandler) {
            chartElement.removeEventListener("mousemove", panMoveHandler);
            chartElement.removeEventListener("touchmove", panMoveHandler);
            setState(chartElement, "panMoveHandler", null);
          }
        }
      },
      //
      bindPan: function() {
        const orgChart = this;
        const chartContainerElement = this.chartContainer;
        const chartElement = this.chart;
        let panStartBoundHandler;
        let panEndBoundHandler;
        if (!chartContainerElement || !chartElement) {
          return;
        }
        this.unbindPan();
        setState(chartElement, "panOriginalOverflow", chartContainerElement.style.overflow);
        setState(chartElement, "panManagedOverflow", true);
        chartContainerElement.style.overflow = "hidden";
        panStartBoundHandler = function(event) {
          orgChart.panStartHandler({
            chart: chartElement,
            originalEvent: event
          });
        };
        panEndBoundHandler = function() {
          orgChart.panEndHandler({
            chart: chartElement
          });
        };
        setState(chartElement, "panStartBoundHandler", panStartBoundHandler);
        setState(chartElement, "panEndBoundHandler", panEndBoundHandler);
        chartElement.addEventListener("mousedown", panStartBoundHandler);
        chartElement.addEventListener("touchstart", panStartBoundHandler);
        getDocument().addEventListener("mouseup", panEndBoundHandler);
        getDocument().addEventListener("touchend", panEndBoundHandler);
        getDocument().addEventListener("touchcancel", panEndBoundHandler);
      },
      //
      unbindPan: function() {
        const chartContainerElement = this.chartContainer;
        const chartElement = this.chart;
        let panStartBoundHandler;
        let panEndBoundHandler;
        if (!chartContainerElement || !chartElement) {
          return;
        }
        if (getState(chartElement, "panManagedOverflow")) {
          chartContainerElement.style.overflow = getState(chartElement, "panOriginalOverflow") || "";
          setState(chartElement, "panManagedOverflow", false);
        }
        panStartBoundHandler = getState(chartElement, "panStartBoundHandler");
        panEndBoundHandler = getState(chartElement, "panEndBoundHandler");
        if (panStartBoundHandler) {
          chartElement.removeEventListener("mousedown", panStartBoundHandler);
          chartElement.removeEventListener("touchstart", panStartBoundHandler);
          setState(chartElement, "panStartBoundHandler", null);
        }
        if (panEndBoundHandler) {
          getDocument().removeEventListener("mouseup", panEndBoundHandler);
          getDocument().removeEventListener("touchend", panEndBoundHandler);
          getDocument().removeEventListener("touchcancel", panEndBoundHandler);
          setState(chartElement, "panEndBoundHandler", null);
        }
      },
      //
      zoomWheelHandler: function(e) {
        const nativeEvent = nativeOf(e);
        const orgChart = e.orgChart;
        const chartContainerElement = orgChart ? orgChart.chartContainer : null;
        const chartContainerRect = chartContainerElement && typeof chartContainerElement.getBoundingClientRect === "function" ? chartContainerElement.getBoundingClientRect() : null;
        const hasPointerPosition = nativeEvent && typeof nativeEvent.clientX === "number" && typeof nativeEvent.clientY === "number";
        let zoomAnchor = null;
        if (!orgChart || !orgChart.chart || !chartContainerElement) {
          return;
        }
        if (chartContainerRect && hasPointerPosition) {
          if (nativeEvent.clientX < chartContainerRect.left || nativeEvent.clientX > chartContainerRect.right || nativeEvent.clientY < chartContainerRect.top || nativeEvent.clientY > chartContainerRect.bottom) {
            return;
          }
          zoomAnchor = {
            x: nativeEvent.clientX,
            y: nativeEvent.clientY
          };
        }
        if (nativeEvent && typeof nativeEvent.preventDefault === "function") {
          nativeEvent.preventDefault();
        }
        const newScale = wheelScale(nativeEvent);
        orgChart.setChartScale(orgChart.chart, newScale, zoomAnchor ?? void 0);
      },
      //
      zoomStartHandler: function(e) {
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
          setState(chartElement, "pinching", true);
          dist = orgChart.getPinchDist(nativeEvent);
          pinchCenter = orgChart.getPinchCenter(nativeEvent);
          setState(chartElement, "pinchDistStart", dist);
          setState(chartElement, "pinchDistEnd", dist);
          setState(chartElement, "pinchCenterStart", pinchCenter);
          setState(chartElement, "pinchCenterEnd", pinchCenter);
        }
      },
      zoomingHandler: function(e) {
        const nativeEvent = nativeOf(e);
        const orgChart = e.orgChart;
        const chartElement = orgChart.chart;
        let dist;
        let pinchCenter;
        if (chartElement && getState(chartElement, "pinching") && nativeEvent.touches && nativeEvent.touches.length === 2) {
          dist = orgChart.getPinchDist(nativeEvent);
          pinchCenter = orgChart.getPinchCenter(nativeEvent);
          setState(chartElement, "pinchDistEnd", dist);
          setState(chartElement, "pinchCenterEnd", pinchCenter);
        }
      },
      zoomEndHandler: function(e) {
        const orgChart = e.orgChart;
        const chartElement = orgChart.chart;
        let diff;
        let pinchCenter;
        if (chartElement && getState(chartElement, "pinching")) {
          setState(chartElement, "pinching", false);
          diff = getState(chartElement, "pinchDistEnd") - getState(chartElement, "pinchDistStart");
          pinchCenter = getState(chartElement, "pinchCenterEnd") || getState(chartElement, "pinchCenterStart") || null;
          if (diff > 0) {
            orgChart.setChartScale(orgChart.chart, 1.2, pinchCenter);
          } else if (diff < 0) {
            orgChart.setChartScale(orgChart.chart, 0.8, pinchCenter);
          }
        }
      },
      //
      bindZoom: function() {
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
        zoomWheelBoundHandler = function(event) {
          orgChart.zoomWheelHandler({
            orgChart,
            originalEvent: event
          });
        };
        zoomStartBoundHandler = function(event) {
          orgChart.zoomStartHandler({
            orgChart,
            originalEvent: event
          });
        };
        zoomingBoundHandler = function(event) {
          orgChart.zoomingHandler({
            orgChart,
            originalEvent: event
          });
        };
        zoomEndBoundHandler = function() {
          orgChart.zoomEndHandler({
            orgChart
          });
        };
        setState(chartElement, "zoomWheelBoundHandler", zoomWheelBoundHandler);
        setState(chartElement, "zoomStartBoundHandler", zoomStartBoundHandler);
        setState(chartElement, "zoomingBoundHandler", zoomingBoundHandler);
        setState(chartElement, "zoomEndBoundHandler", zoomEndBoundHandler);
        chartContainerElement.addEventListener("wheel", zoomWheelBoundHandler);
        chartContainerElement.addEventListener("touchstart", zoomStartBoundHandler);
        getDocument().addEventListener("touchmove", zoomingBoundHandler);
        getDocument().addEventListener("touchend", zoomEndBoundHandler);
      },
      unbindZoom: function() {
        const chartContainerElement = this.chartContainer;
        const chartElement = this.chart;
        let zoomWheelBoundHandler;
        let zoomStartBoundHandler;
        let zoomingBoundHandler;
        let zoomEndBoundHandler;
        if (!chartContainerElement || !chartElement) {
          return;
        }
        zoomWheelBoundHandler = getState(chartElement, "zoomWheelBoundHandler");
        zoomStartBoundHandler = getState(chartElement, "zoomStartBoundHandler");
        zoomingBoundHandler = getState(chartElement, "zoomingBoundHandler");
        zoomEndBoundHandler = getState(chartElement, "zoomEndBoundHandler");
        if (zoomWheelBoundHandler) {
          chartContainerElement.removeEventListener("wheel", zoomWheelBoundHandler);
          setState(chartElement, "zoomWheelBoundHandler", null);
        }
        if (zoomStartBoundHandler) {
          chartContainerElement.removeEventListener("touchstart", zoomStartBoundHandler);
          setState(chartElement, "zoomStartBoundHandler", null);
        }
        if (zoomingBoundHandler) {
          getDocument().removeEventListener("touchmove", zoomingBoundHandler);
          setState(chartElement, "zoomingBoundHandler", null);
        }
        if (zoomEndBoundHandler) {
          getDocument().removeEventListener("touchend", zoomEndBoundHandler);
          setState(chartElement, "zoomEndBoundHandler", null);
        }
      },
      //
      getPinchDist: function(e) {
        const nativeEvent = nativeOf(e);
        return Math.sqrt((nativeEvent.touches[0].clientX - nativeEvent.touches[1].clientX) * (nativeEvent.touches[0].clientX - nativeEvent.touches[1].clientX) + (nativeEvent.touches[0].clientY - nativeEvent.touches[1].clientY) * (nativeEvent.touches[0].clientY - nativeEvent.touches[1].clientY));
      },
      getPinchCenter: function(e) {
        const nativeEvent = nativeOf(e);
        return {
          x: (nativeEvent.touches[0].clientX + nativeEvent.touches[1].clientX) / 2,
          y: (nativeEvent.touches[0].clientY + nativeEvent.touches[1].clientY) / 2
        };
      },
      //
      setChartScale: function(chartEl, newScale, zoomAnchor) {
        this.interaction.stopAnimation?.();
        const chartElement = getElement(chartEl);
        if (!chartElement || !Number.isFinite(newScale) || newScale <= 0) return;
        if (chartElement === this.chart && this.rendererView) this.rendererView.setScale(newScale, zoomAnchor);
        else scaleDomChart(this, chartElement, newScale, zoomAnchor);
      }
      //
    };
  }
});

// src/layout/GraphWorker.ts
function startGraphWorker(scheduler, ranks, width, current, done) {
  const slots = /* @__PURE__ */ new Map();
  const input = ranks.map((row) => row.map((slot) => {
    const copy = {
      rank: slot.rank,
      width: slot.vertex ? width : slot.width,
      height: 0,
      x: 0,
      up: [],
      down: []
    };
    slots.set(slot, copy);
    return copy;
  }));
  for (const [slot, copy] of slots) {
    copy.up = slot.up.map((peer) => slots.get(peer));
    copy.down = slot.down.map((peer) => slots.get(peer));
  }
  const code = `self.onmessage=({data})=>self.postMessage({
    span:(${positionGraphRanks})(data.ranks), x:data.ranks.map(row=>row.map(slot=>slot.x))
  })`;
  scheduler.run(code, { ranks: input }, (result, error) => {
    if (!result || !current()) return done(void 0, error);
    ranks.forEach((row, i) => row.forEach((slot, j) => {
      slot.x = result.x[i][j];
    }));
    done(result.span);
  });
}
var init_GraphWorker = __esm({
  "src/layout/GraphWorker.ts"() {
    "use strict";
    init_GraphGeometry();
  }
});

// src/renderers/CardStyle.ts
function cardStyle(colors) {
  if (colors) for (const key of ["borderWidth", "borderRadius", "shadowBlur", "fontSize"]) {
    const n = colors[key];
    if (n !== void 0 && (!Number.isFinite(n) || n < 0 || key === "fontSize" && !n)) throw new RangeError(`Invalid ${key}`);
  }
  if (colors?.avatarSize !== void 0 && (!Number.isFinite(colors.avatarSize) || colors.avatarSize <= 0)) {
    throw new RangeError("avatarSize must be a positive finite number");
  }
  if (colors?.avatarRadius !== void 0 && (!Number.isFinite(colors.avatarRadius) || colors.avatarRadius < 0)) {
    throw new RangeError("avatarRadius must be a nonnegative finite number");
  }
  return colors;
}
function describeSurface(colors, active = false, selected = false) {
  return {
    kind: "surface",
    fill: selected ? colors?.selectedColor : active ? colors?.hoverColor : colors?.backgroundColor,
    radius: colors?.borderRadius,
    stroke: colors?.borderColor,
    width: colors?.borderWidth ?? (colors?.borderColor ? 1 : void 0),
    shadow: colors?.shadowColor,
    blur: colors?.shadowBlur ?? (active ? 8 : 3),
    offset: active ? 4 : 2
  };
}
function decorations(colors, office) {
  const value = colors?.badge || office;
  return {
    status: colors?.statusColor ? { kind: "status", color: colors.statusColor } : void 0,
    badge: value ? { kind: "badge", value, fill: colors?.badgeColor, color: colors?.badgeTextColor } : void 0
  };
}
function styleCard(node, colors) {
  const surface = describeSurface(colors);
  for (const [key, value] of Object.entries({
    hover: colors?.hoverColor,
    selected: colors?.selectedColor,
    match: colors?.matchColor
  })) node.style.setProperty(`--oc-custom-${key}`, value ?? "");
  for (const face of node.querySelectorAll(":scope > .node-surface, :scope > .title, :scope > .content")) {
    face.style.fontFamily = colors?.fontFamily ?? "";
    face.style.fontWeight = String(colors?.fontWeight ?? "");
    face.style.fontSize = colors?.fontSize ? `${colors.fontSize}px` : "";
    face.style.borderRadius = surface.radius !== void 0 ? `${surface.radius}px` : "";
    face.style.outline = surface.width || surface.stroke ? `${surface.width}px solid ${surface.stroke ?? "var(--oc-line-color)"}` : "";
    face.style.boxShadow = colors?.shadowBlur !== void 0 || colors?.shadowColor ? `0 ${surface.offset}px ${surface.blur}px ${surface.shadow ?? "rgba(0,0,0,.2)"}` : "";
    face.classList.toggle("oc-card-background", !!surface.fill);
    face.style.setProperty("--oc-card-background", surface.fill ?? "");
    face.style.setProperty("--oc-node-color", colors?.color ?? "");
    face.style.setProperty("--oc-node-content-color", colors?.contentColor ?? "");
    if (colors?.textAlign || face.style.getPropertyValue("--oc-card-align")) {
      face.classList.toggle("oc-card-aligned", !!colors?.textAlign);
      face.style.setProperty("--oc-card-align", colors?.textAlign ?? "");
    }
    if (!face.classList.contains("title")) continue;
    face.classList.toggle("oc-card-avatar", colors?.avatarSize !== void 0 || colors?.avatarRadius !== void 0);
    face.querySelectorAll(":scope > .oc-card-badge, :scope > .oc-card-status").forEach((el) => el.remove());
    face.style.setProperty("--oc-avatar-size", colors?.avatarSize === void 0 ? "" : `${colors.avatarSize}px`);
    face.style.setProperty("--oc-avatar-radius", colors?.avatarRadius === void 0 ? "" : `${colors.avatarRadius}px`);
    const parts = decorations(colors);
    if (parts.status) {
      const dot = node.ownerDocument.createElement("span");
      dot.className = "oc-card-status";
      dot.style.backgroundColor = parts.status.color;
      face.prepend(dot);
    }
    if (parts.badge) {
      const badge = node.ownerDocument.createElement("span");
      badge.className = "oc-card-badge";
      badge.textContent = parts.badge.value;
      if (parts.badge.fill) badge.style.backgroundColor = parts.badge.fill;
      if (parts.badge.color) badge.style.color = parts.badge.color;
      face.prepend(badge);
    }
  }
}
var init_CardStyle = __esm({
  "src/renderers/CardStyle.ts"() {
    "use strict";
  }
});

// src/renderers/Drawing.ts
function describeTemplate(node, template, markup) {
  const html2 = markup ?? template(node);
  if (typeof html2 !== "string") throw new TypeError("nodeTemplate must return a string");
  return { kind: "html", html: html2 };
}
function overviewCard(x, y, width, height, color) {
  return { kind: "overview", x, y, width, height, color };
}
function legendStroke(dashed) {
  return dashed ? graphDash : [];
}
function describeCard(node, options, face, styled = true) {
  const colors = styled && options.nodeStyle ? cardStyle(options.nodeStyle(snapshotOf(node))) : void 0;
  return {
    kind: "node",
    title: face?.title ?? String(node[options.nodeTitle] ?? ""),
    content: face?.content ?? (options.nodeContent === void 0 ? void 0 : String(node[options.nodeContent] ?? "")),
    avatar: face?.avatar,
    office: face?.office,
    html: face?.html,
    colors
  };
}
function drawParts(face, colors, width, height, lineHeight, parent, measure, emit) {
  const { badge, status } = decorations(colors, face.office);
  const badgeWidth = badge ? Math.min(width * 0.4, measure(badge.value) + 8) : 0;
  const titleY = (face.content === void 0 ? height : lineHeight) / 2;
  const size = Math.min(lineHeight, colors?.avatarSize ?? lineHeight * 0.9);
  const inset = face.avatar ? size + 4 : 0;
  const rightInset = badgeWidth + (status ? 12 : 0);
  const titleWidth = width - (parent ? 16 : 0) - rightInset - inset;
  const align = colors?.textAlign ?? "center";
  const offset = align === "left" ? -1 : align === "right" ? 1 : 0;
  if (face.avatar) emit({
    kind: "image",
    src: face.avatar,
    x: (parent ? 16 : 0) + inset / 2,
    y: titleY,
    size,
    radius: colors?.avatarRadius
  });
  if (titleWidth > 0) emit({
    kind: "text",
    role: "title",
    value: face.title ?? "",
    align,
    color: colors?.color,
    x: width / 2 + (parent ? 7 : 0) + (inset - rightInset + offset * titleWidth) / 2,
    y: titleY,
    width: titleWidth
  });
  if (status) emit({ ...status, x: width - badgeWidth - 6, y: titleY, radius: 4 });
  if (parent) emit({ kind: "parent", x: 4, y: titleY });
  if (badge) emit({
    ...badge,
    x: width - badgeWidth,
    y: colors?.badge ? titleY - lineHeight / 2 : 0,
    width: badgeWidth,
    height: lineHeight
  });
  if (face.content !== void 0) emit({
    kind: "text",
    role: "content",
    value: face.content,
    align,
    color: colors?.contentColor,
    x: (1 + offset) * width / 2,
    y: lineHeight * 1.5,
    width
  });
}
function verticalSegments(routes) {
  return routes.flatMap((route) => graphSegments(route).filter(([a, b]) => a[0] === b[0])).sort(([a], [b]) => a[0] - b[0]);
}
function drawRoute(pen, { points, verticals }) {
  pen.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (verticals && a[0] !== b[0] && a[1] === b[1]) {
      const sign = Math.sign(b[0] - a[0]);
      const cuts = /* @__PURE__ */ new Set();
      const left = Math.min(a[0], b[0]) + 4, right = Math.max(a[0], b[0]) - 4;
      let lo = 0, hi = verticals.length;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (verticals[mid][0][0] <= left) lo = mid + 1;
        else hi = mid;
      }
      for (; lo < verticals.length; lo++) {
        const [c, e] = verticals[lo];
        if (c[0] >= right) break;
        if (a[1] > Math.min(c[1], e[1]) && a[1] < Math.max(c[1], e[1])) cuts.add(c[0]);
      }
      let last = a[0];
      for (const x of [...cuts].sort((l, r) => sign * (l - r))) {
        if ((x - last) * sign > 3) pen.lineTo(x - sign * 3, a[1]);
        pen.moveTo(x + sign * 3, a[1]);
        last = x + sign * 3;
      }
    }
    pen.lineTo(...b);
  }
}
function graphRoutePath(points, verticals) {
  let d = "", lastX = 0, lastY = 0;
  drawRoute({
    moveTo(x, y) {
      d += `${d ? " " : ""}M ${x} ${y}`;
      lastX = x;
      lastY = y;
    },
    lineTo(x, y) {
      d += x === lastX ? ` V ${y}` : y === lastY ? ` H ${x}` : ` L ${x} ${y}`;
      lastX = x;
      lastY = y;
    }
  }, { kind: "route", points, verticals });
  return d;
}
function drawEdge(pen, { style, x1, y1, x2, y2, split }) {
  pen.moveTo(x1, y1);
  if (style?.route === "straight") pen.lineTo(x2, y2);
  else if (style?.route === "bezier") pen.bezierCurveTo(x1, split, x2, split, x2, y2);
  else {
    const r = Math.min(style?.radius ?? 0, Math.abs(x2 - x1) / 2, Math.abs(split - y1), Math.abs(y2 - split));
    const dx = Math.sign(x2 - x1) * r, dy = Math.sign(y2 - y1) * r;
    pen.lineTo(x1, split - dy);
    if (r) pen.quadraticCurveTo(x1, split, x1 + dx, split);
    pen.lineTo(x2 - dx, split);
    if (r) pen.quadraticCurveTo(x2, split, x2, split + dy);
    pen.lineTo(x2, y2);
  }
}
var defaultConnectorWidth;
var init_Drawing = __esm({
  "src/renderers/Drawing.ts"() {
    "use strict";
    init_Hierarchy();
    init_CardStyle();
    init_GraphGeometry();
    defaultConnectorWidth = 1;
  }
});

// src/renderers/CanvasConnections.ts
function drawCanvasScene(ctx, scene, layout, frame, card) {
  const { links, graphLines, dashedLines, legendItems, center } = scene;
  const { width, height, row, column, indent, gutter, levelGap } = scene.metrics;
  const { left, right, top, bottom, scale, labels, line, text, legendFont } = frame;
  function draw(box, x, y) {
    if (x > right || x + box.width < left || y > bottom || y + box.height < top) return;
    const cx = x + center(box);
    card(box.node, cx, y, box.level, box.parent);
    const { leaves, children: children2, vertical } = box;
    const count = leaves?.length ?? children2.length;
    if (!count) return;
    if (box.columns) {
      if (!leaves) {
        for (const child of children2) draw(child, x + child.x, y + child.y);
      } else if (row * scale < 2) {
        ctx.fillStyle = line;
        ctx.fillRect(x, y, box.width, box.height);
      } else {
        const firstCol = Math.max(0, Math.floor((left - x) / column));
        const endCol = Math.min(box.columns, Math.ceil((right - x) / column));
        const endRow = Math.min(Math.floor(count / box.columns), Math.floor((bottom - y) / row));
        for (let r = Math.max(0, Math.floor((top - y) / row)); r <= endRow; r++) {
          for (let col = firstCol; col < endCol; col++) {
            const leaf = leaves[r * box.columns + col - 1];
            if (leaf) card(leaf, x + (col + 0.5) * column, y + r * row, box.level + 1, box);
          }
        }
      }
      return;
    }
    const first = leaves ? Math.max(0, Math.floor(vertical ? (top - y - levelGap) / row : (left - x) / column)) : 0;
    const end = leaves ? Math.min(count, Math.ceil(vertical ? (bottom - y - levelGap) / row : (right - x) / column)) : count;
    if (leaves && (vertical ? row : column) * scale < 2) {
      ctx.fillStyle = line;
      if (vertical) ctx.fillRect(cx + indent - width / 2, y + levelGap, width, box.height - levelGap);
      else ctx.fillRect(x, y + levelGap, box.width, height);
      return;
    }
    const childX = (i) => x + (leaves ? vertical ? indent + column / 2 : (i + 0.5) * column : children2[i].x + center(children2[i]));
    const childY = (i) => y + (leaves ? levelGap + (vertical ? i * row : 0) : children2[i].y);
    const trunk = cx - width / 2 - gutter;
    const split = y + (height + levelGap) / 2;
    ctx.beginPath();
    const route = frame.connector?.route;
    if (!vertical && (route && route !== "orthogonal" || frame.connector?.radius)) {
      const start = leaves && cx >= left ? 0 : first;
      const stop = leaves && cx <= right ? count : end;
      if (y + height + gutter <= bottom && y + levelGap - gutter >= top) for (let i = start; i < stop; i++) {
        const x1 = cx, y1 = y + height + gutter;
        const x2 = childX(i), y2 = childY(i) - gutter;
        drawEdge(ctx, { kind: "edge", style: frame.connector, x1, y1, x2, y2, split });
      }
    } else {
      ctx.moveTo(cx, y + height + gutter);
      ctx.lineTo(cx, split);
      if (vertical) {
        ctx.lineTo(trunk, split);
        ctx.lineTo(trunk, childY(count - 1) + height / 2);
      } else {
        ctx.moveTo(Math.min(cx, childX(0)), split);
        ctx.lineTo(Math.max(cx, childX(count - 1)), split);
      }
      for (let i = first; i < end; i++) {
        if (vertical) {
          ctx.moveTo(trunk, childY(i) + height / 2);
          ctx.lineTo(childX(i) - width / 2, childY(i) + height / 2);
        } else {
          ctx.moveTo(childX(i), split);
          ctx.lineTo(childX(i), childY(i) - gutter);
        }
      }
    }
    ctx.stroke();
    for (let i = first; i < end; i++) {
      if (leaves) card(leaves[i], childX(i), childY(i), box.level + 1, box);
      else draw(children2[i], x + children2[i].x, y + children2[i].y);
    }
  }
  if (scene.kind === "graph") {
    let routes = crossings.get(scene);
    if (!routes || routes.revision !== scene.routeRevision) {
      routes = { revision: scene.routeRevision, verticals: verticalSegments([...graphLines, ...dashedLines]) };
      crossings.set(scene, routes);
    }
    const { verticals } = routes;
    for (const lines of [graphLines, dashedLines]) {
      if (!lines.length) continue;
      ctx.setLineDash(legendStroke(lines === dashedLines || !!frame.connector?.dashed));
      ctx.beginPath();
      for (const points of lines) {
        drawRoute(ctx, { kind: "route", points, verticals });
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const member of scene.query(left, top, right, bottom)) card(member.node, member.x, member.y, member.level);
    if (labels && legendItems.length) {
      ctx.font = legendFont;
      ctx.textAlign = "left";
      ctx.fillStyle = text;
      for (const item of legendItems) {
        ctx.setLineDash(legendStroke(item.dashed));
        ctx.beginPath();
        ctx.moveTo(item.x, item.y);
        ctx.lineTo(item.x + 24, item.y);
        ctx.stroke();
        ctx.fillText(item.label, item.x + 30, item.y, layout.width - item.x - 30);
      }
    }
  } else if (scene.kind === "family") {
    ctx.beginPath();
    for (const link of links) {
      ctx.moveTo(link.x, link.y);
      ctx.lineTo(link.endX, link.endY);
    }
    ctx.stroke();
    for (const member of scene.query(left, top, right, bottom)) card(member.node, member.x, member.y, member.level, member.parent);
  } else draw(layout, 0, 0);
}
var crossings;
var init_CanvasConnections = __esm({
  "src/renderers/CanvasConnections.ts"() {
    "use strict";
    init_Drawing();
    crossings = /* @__PURE__ */ new WeakMap();
  }
});

// src/renderers/CanvasExport.ts
function boundedExportScale(width, height, requested) {
  return Math.min(
    Number.isFinite(requested) && requested > 0 ? requested : 1,
    16384 / Math.max(width, height),
    Math.sqrt(16777216 / (width * height))
  );
}
async function exportCanvas(input) {
  const { view, size, notes, padding, exportScale, background, render, avatars, signal } = input;
  for (const note of notes) {
    size.width = Math.max(size.width, note.x + note.width);
    size.height = Math.max(size.height, note.y + note.height);
  }
  const { x, y: offsetY, width: w, height: h } = input.region ?? { x: 0, y: 0, width: size.width + padding * 2, height: size.height + padding * 2 };
  const scale = boundedExportScale(w, h, exportScale);
  const canvas2 = view.ownerDocument.createElement("canvas");
  canvas2.width = Math.max(1, Math.floor(w * scale));
  canvas2.height = Math.max(1, Math.floor(h * scale));
  const ctx = canvas2.getContext("2d");
  if (!ctx) throw new Error("Cannot create Canvas export context");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas2.width, canvas2.height);
  ctx.scale(scale, scale);
  ctx.translate(padding - x, padding - offsetY);
  const jobs = [];
  const stage = view.ownerDocument.createElement("div");
  input.paint(ctx, scale, jobs, stage);
  if (jobs.length) await Promise.all(jobs);
  signal.throwIfAborted();
  avatars.trim();
  if (stage.childElementCount) {
    if (!render) throw new Error("Canvas HTML card export requires html2canvas");
    Object.assign(stage.style, {
      position: "absolute",
      left: "-100000px",
      top: "0",
      width: `${size.width}px`,
      height: `${size.height}px`,
      pointerEvents: "none"
    });
    view.appendChild(stage);
    try {
      const crop = input.region ? { x: x - padding, y: offsetY - padding, width: w, height: h } : size;
      const image = await render(stage, { ...crop, scale, backgroundColor: null, useCORS: true, onclone() {
      } });
      signal.throwIfAborted();
      if (input.region) ctx.drawImage(image, x - padding, offsetY - padding, w, h);
      else ctx.drawImage(image, 0, 0, size.width, size.height);
    } finally {
      stage.remove();
    }
  }
  for (const note of notes) {
    ctx.save();
    ctx.fillStyle = "#fff";
    ctx.fillRect(note.x, note.y, note.width, note.height);
    ctx.strokeStyle = "#94a3b8";
    ctx.strokeRect(note.x, note.y, note.width, note.height);
    ctx.beginPath();
    ctx.rect(note.x, note.y, note.width, note.height);
    ctx.clip();
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillStyle = "#18364f";
    ctx.textBaseline = "top";
    let y = note.y + 7;
    for (const paragraph of note.text.split("\n")) {
      let line = "";
      for (const char of paragraph) {
        if (ctx.measureText(line + char).width > note.width - 14) {
          ctx.fillText(line, note.x + 7, y);
          y += 19.6;
          line = "";
        }
        line += char;
      }
      ctx.fillText(line, note.x + 7, y);
      y += 19.6;
      if (y >= note.y + note.height) break;
    }
    ctx.restore();
  }
  return { canvas: canvas2, scale };
}
function vectorChart(doc, size, style) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${size.width} ${size.height}`);
  svg.setAttribute("width", String(size.width));
  svg.setAttribute("height", String(size.height));
  const paths = doc.createElementNS(ns, "g");
  svg.append(paths);
  function element(name, values, parent = svg) {
    const part = doc.createElementNS(ns, name);
    for (const [key, value] of Object.entries(values)) part.setAttribute(key, String(value));
    parent.appendChild(part);
    return part;
  }
  const line = style?.color ?? "#3a695e";
  function path(d, dash = style?.dashed ? "6 4" : "none") {
    if (d) element("path", { d, fill: "none", stroke: line, "stroke-width": style?.width ?? defaultConnectorWidth, "stroke-dasharray": dash }, paths);
  }
  function card(rect, description) {
    const { content, colors } = description;
    const { x, y, width, height } = rect;
    const group = element("svg", { x, y, width, height, overflow: "hidden" });
    const surface = describeSurface(colors);
    element("rect", {
      width,
      height,
      rx: surface.radius ?? 0,
      fill: surface.fill ?? "#eef6f4",
      stroke: surface.stroke ?? line,
      "stroke-width": surface.width ?? 1
    }, group);
    drawParts(
      { ...description, avatar: void 0 },
      colors,
      width,
      height,
      content === void 0 ? height : height / 2,
      false,
      (value) => value.length * 6,
      (part) => {
        if (part.kind === "badge") {
          element("rect", { x: part.x, y: part.y, width: part.width, height: part.height, fill: part.fill ?? line }, group);
          element("text", {
            x: part.x + part.width / 2,
            y: part.y + part.height / 2,
            "dominant-baseline": "central",
            "text-anchor": "middle",
            "font-size": 10,
            fill: part.color ?? "#fff"
          }, group).textContent = part.value;
        }
        if (part.kind === "status") element("circle", { cx: part.x, cy: part.y, r: part.radius, fill: part.color }, group);
        if (part.kind !== "text") return;
        const { align } = part;
        element("text", {
          x: part.x + (align === "left" ? 4 : align === "right" ? -4 : 0),
          y: part.y,
          "dominant-baseline": "central",
          "text-anchor": align === "left" ? "start" : align === "right" ? "end" : "middle",
          "font-family": colors?.fontFamily ?? "sans-serif",
          "font-size": colors?.fontSize ?? 12,
          "font-weight": colors?.fontWeight ?? (part.role === "content" ? "normal" : "bold"),
          fill: part.color ?? "#18364f"
        }, group).textContent = part.value;
      }
    );
  }
  function pen(project) {
    let d = "", dash = style?.dashed ? "6 4" : "none";
    function point(x, y) {
      const p = project(x, y);
      return `${p.x} ${p.y}`;
    }
    return {
      fillStyle: line,
      font: "",
      textAlign: "center",
      beginPath() {
        d = "";
      },
      moveTo(x, y) {
        d += `M${point(x, y)}`;
      },
      lineTo(x, y) {
        d += `L${point(x, y)}`;
      },
      quadraticCurveTo(a, b, x, y) {
        d += `Q${point(a, b)} ${point(x, y)}`;
      },
      bezierCurveTo(a, b, c, e, x, y) {
        d += `C${point(a, b)} ${point(c, e)} ${point(x, y)}`;
      },
      stroke() {
        path(d, dash);
      },
      setLineDash(values) {
        dash = Array.from(values).join(" ") || "none";
      },
      fillText(text, x, y) {
        element("text", { ...project(x, y), "font-size": 12 }).textContent = text;
      },
      fillRect(x, y, width, height) {
        element("rect", { ...project(x, y), width, height, fill: line });
      }
    };
  }
  return { pen, path, card, serialize: () => new doc.defaultView.XMLSerializer().serializeToString(svg) };
}
var init_CanvasExport = __esm({
  "src/renderers/CanvasExport.ts"() {
    "use strict";
    init_Drawing();
  }
});

// src/renderers/CanvasHitTest.ts
function canvasCenter(scene, node, box, x = 0, y = 0, path) {
  const { members, center } = scene;
  const { height, column, row, indent, levelGap } = scene.metrics;
  if (scene.kind !== "tree") {
    const member = members.get(node);
    return member && { x: member.x, y: member.y + height / 2 };
  }
  if (box.node === node) return { x: x + center(box), y: y + height / 2 };
  if (box.leaves) {
    const i = box.leaves.indexOf(node);
    if (i < 0) return;
    if (box.columns) return {
      x: x + ((i + 1) % box.columns + 0.5) * column,
      y: y + Math.floor((i + 1) / box.columns) * row + height / 2
    };
    return {
      x: x + (box.vertical ? indent + column / 2 : (i + 0.5) * column),
      y: y + levelGap + (box.vertical ? i * row : 0) + height / 2
    };
  }
  for (const child of box.children) {
    if (path && path[child.level - 1] !== child.node) continue;
    const point = canvasCenter(scene, node, child, x + child.x, y + child.y, path);
    if (point) return point;
  }
  return;
}
function canvasMarquee(scene, layout, a, b, nodeId) {
  const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y);
  const { column, height, levelGap, row, indent } = scene.metrics;
  const ids = [];
  function add(node, x, y) {
    const id = node[nodeId];
    if (x >= left && x <= right && y >= top && y <= bottom && (typeof id === "number" || typeof id === "string")) ids.push(id);
  }
  function visit(box, x, y) {
    if (x > right || y > bottom || x + box.width < left || y + box.height < top) return;
    add(box.node, x + scene.center(box), y + height / 2);
    for (const child of box.children) visit(child, x + child.x, y + child.y);
    const { leaves, columns, vertical } = box;
    if (!leaves) return;
    const cols = columns || (vertical ? 1 : leaves.length);
    const startX = x + (vertical && !columns ? indent : 0) + column / 2;
    const startY = y + (columns ? 0 : levelGap) + height / 2;
    const last = Math.floor((leaves.length - (columns ? 0 : 1)) / cols);
    const firstCol = Math.max(0, Math.floor((left - startX) / column));
    const lastCol = Math.min(cols - 1, Math.ceil((right - startX) / column));
    for (let r = Math.max(0, Math.floor((top - startY) / row)); r <= last && startY + r * row <= bottom; r++) {
      for (let c = firstCol; c <= lastCol; c++) {
        const node = leaves[r * cols + c - (columns ? 1 : 0)];
        if (node) add(node, startX + c * column, startY + r * row);
      }
    }
  }
  if (scene.kind === "tree") visit(layout, 0, 0);
  else for (const box of scene.query(left, top, right, bottom)) add(box.node, box.x, box.y + height / 2);
  return ids;
}
function canvasHit(scene, layout, point, labels) {
  const { members, center } = scene;
  const { width, height, gutter, column, row, indent, levelGap } = scene.metrics;
  const contains = (x2, y2) => Math.abs(point.x - x2) <= width / 2 + gutter && point.y >= y2 - gutter && point.y <= y2 + height + gutter;
  if (scene.kind !== "tree") {
    for (const member of scene.query(point.x, point.y, point.x, point.y)) {
      if ((labels || scene.kind === "graph" || member.node.children?.length) && contains(member.x, member.y)) return member;
    }
    return;
  }
  let box = layout, x = 0, y = 0;
  while (true) {
    const cx = x + center(box);
    if ((labels || box.node.children?.length) && contains(cx, y)) {
      return { node: box.node, parent: box.parent, level: box.level, x: cx, y, closed: box.closed, compact: box.compact };
    }
    if (box.columns) {
      if (box.leaves) {
        if (!labels) return;
        const col = Math.floor((point.x - x) / column), r = Math.floor((point.y - y + gutter) / row);
        if (col < 0 || col >= box.columns || r < 0) return;
        const node = box.leaves[r * box.columns + col - 1];
        const leafX = x + (col + 0.5) * column, leafY = y + r * row;
        if (!node || !contains(leafX, leafY)) return;
        return { node, parent: box, level: box.level + 1, x: leafX, y: leafY, closed: false };
      }
      const child = box.children.find((sub) => point.x >= x + sub.x && point.x < x + sub.x + sub.width && point.y >= y + sub.y - gutter && point.y < y + sub.y + sub.height + gutter);
      if (!child) return;
      box = child;
      x += box.x;
      y += box.y;
      continue;
    }
    if (box.leaves) {
      if (!labels) return;
      const i = Math.floor(box.vertical ? (point.y - y - levelGap + gutter) / row : (point.x - x) / column);
      const node = box.leaves[i];
      const leafX = box.vertical ? cx + indent : x + (i + 0.5) * column;
      const leafY = y + levelGap + (box.vertical ? i * row : 0);
      if (!node || !contains(leafX, leafY)) return;
      return { node, parent: box, level: box.level + 1, x: leafX, y: leafY, closed: false };
    }
    const axis = box.vertical ? "y" : "x";
    const offset = box.vertical ? point.y - y + gutter : point.x - x;
    let lo = 0, hi = box.children.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (box.children[mid][axis] <= offset) lo = mid + 1;
      else hi = mid;
    }
    if (!lo) return;
    box = box.children[lo - 1];
    x += box.x;
    y += box.y;
  }
}
function canvasEdgeAt(scene, point, distance) {
  let nearest;
  for (const [points, edge] of scene.graphTargets) {
    for (const [[x, y], [endX, endY]] of graphSegments(points)) {
      const dx = point.x - clampValue(point.x, Math.min(x, endX), Math.max(x, endX));
      const dy = point.y - clampValue(point.y, Math.min(y, endY), Math.max(y, endY));
      const gap = Math.hypot(dx, dy);
      if (gap <= distance) {
        distance = gap;
        nearest = edge;
      }
    }
  }
  return nearest;
}
var init_CanvasHitTest = __esm({
  "src/renderers/CanvasHitTest.ts"() {
    "use strict";
    init_CanvasView();
    init_GraphGeometry();
  }
});

// src/renderers/CanvasInteraction.ts
function bindCanvasInteraction(input) {
  const {
    view,
    controls,
    signal,
    graph,
    scene,
    options,
    multi,
    editingControl: editingControl2,
    select,
    selectIds,
    graphSelection: graphSelection2,
    graphVertex: graphVertex2,
    isElementNode: isElementNode2,
    pointerPoint,
    hitAt,
    project,
    hover,
    redraw,
    positionOverlay,
    destination
  } = input;
  const { members } = scene;
  function on(type, listener, settings = false) {
    view.addEventListener(type, listener, { ...typeof settings === "boolean" ? { capture: settings } : settings, signal });
  }
  const clipboardEnabled = options.graphClipboard ?? options.graphDraggable === true;
  if (graph && clipboardEnabled) {
    on("pointerdown", (event) => {
      if (event.button || event.defaultPrevented || isElementNode2(event.target) && (controls.contains(event.target) || event.target.closest(editingControl2))) return;
      const box = isElementNode2(event.target) && event.target.closest(".oc-text-box");
      if (box && isElementNode2(event.target) && event.target.closest(editingControl2)) return;
      const hit = box ? void 0 : hitAt(pointerPoint(event));
      const boxes = new Set(graphSelection2(view));
      if (box && !(event.ctrlKey || event.metaKey)) {
        if (!boxes.has(box)) {
          selectIds([]);
          select();
          for (const item of boxes) input.markSelection(item, false);
        }
        return;
      }
      view.focus({ preventScroll: true });
      if ((box || hit) && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const next = new Set(multi);
        const selected = input.selected();
        if (selected) {
          next.add(selected);
          select();
        }
        if (box && !boxes.delete(box)) boxes.add(box);
        if (box && !boxes.has(box)) input.markSelection(box, false);
        for (const item of boxes) input.markSelection(item, true);
        if (hit && !next.delete(hit.node)) next.add(hit.node);
        selectIds(Array.from(next, (node) => String(node[options.nodeId])));
      } else if (!hit || !multi.has(hit.node) || !options.graphDraggable) {
        selectIds([]);
        for (const item of boxes) input.markSelection(item, false);
      }
    }, true);
    on("keydown", (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        for (const item of graphSelection2(view)) input.markSelection(item, false);
        selectIds([]);
        select();
      }
    });
  }
  if (graph && options.graphDraggable) {
    let notify2 = function(type, current) {
      for (const [vertex, [x, y]] of current.origins) {
        input.notifyMove(type, vertex, x + current.dx, y + current.dy, current.blocked);
      }
    }, moveNotes2 = function(current) {
      for (const [box, [x, y]] of current.boxes) {
        box.style.left = `${x + current.dx}px`;
        box.style.top = `${y + current.dy}px`;
      }
    }, update2 = function(current, point) {
      if (current.layout !== input.layout()) return;
      const dx = clampValue(Math.round(point.x - current.start.x), current.minX, current.maxX);
      const dy = options.graphDraggable === "horizontal" ? 0 : clampValue(Math.round(point.y - current.start.y), current.minY, current.maxY);
      current.blocked = current.origins.size > 0 && !scene.previewGraph?.({ origins: current.origins, dx, dy });
      view.style.cursor = current.blocked ? "not-allowed" : "grabbing";
      if (current.blocked) return;
      current.dx = dx;
      current.dy = dy;
      moveNotes2(current);
      redraw(project(0, 0), 0);
      notify2("orgchart:graphdrag", current);
    }, finish2 = function(event) {
      const current = drag;
      if (!current || current.id !== event.pointerId) return;
      event.stopImmediatePropagation();
      drag = void 0;
      if (frame !== void 0) {
        win.cancelAnimationFrame(frame);
        frame = void 0;
      }
      if (view.hasPointerCapture(current.id)) view.releasePointerCapture(current.id);
      view.style.cursor = "";
      view.classList.remove("graph-dragging");
      if (current.layout !== input.layout()) return;
      const commit = event.type === "pointerup";
      if (!current.moved) {
        if (commit) {
          selectIds([]);
          for (const box of current.boxes.keys()) input.markSelection(box, false);
          select(current.vertex?.data);
        }
        return;
      }
      if (!commit) {
        scene.previewGraph?.();
        redraw(project(0, 0), 0);
        current.dx = current.dy = 0;
        moveNotes2(current);
        notify2("orgchart:graphdrag", current);
        return;
      }
      update2(current, pointerPoint(event));
      view.style.cursor = "";
      if ((current.dx || current.dy) && !signal.aborted && current.layout === input.layout()) {
        input.commitMove(current.origins, current.dx, current.dy);
        notify2("orgchart:graphmove", current);
      }
    };
    var notify = notify2, moveNotes = moveNotes2, update = update2, finish = finish2;
    const win = view.ownerDocument.defaultView;
    let drag, frame;
    on("pointerdown", (event) => {
      if (drag || event.defaultPrevented || event.button !== 0 || !isElementNode2(event.target) || controls.contains(event.target) || event.target.closest(`${editingControl2}, .oc-text-resize`)) return;
      const start = pointerPoint(event);
      const note = event.target.closest(".oc-text-box");
      const hit = note ? void 0 : hitAt(start);
      const notes = clipboardEnabled ? graphSelection2(view) : [];
      if (!hit && (!note || !notes.includes(note) || notes.length + multi.size < 2)) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if (event.isTrusted) view.setPointerCapture(event.pointerId);
      const vertex = hit && graphVertex2(graph, String(hit.node[options.nodeId]));
      const origins = /* @__PURE__ */ new Map();
      const boxes = /* @__PURE__ */ new Map();
      let minX = -Infinity, minY = -Infinity, maxX = Infinity, maxY = Infinity;
      for (const box of notes) {
        const x = box.offsetLeft, y = box.offsetTop;
        boxes.set(box, [x, y]);
        minX = Math.max(minX, -x);
        minY = Math.max(minY, -y);
        maxX = Math.min(maxX, Math.max(0, input.textLayer().clientWidth - box.offsetWidth - x));
        maxY = Math.min(maxY, Math.max(0, input.textLayer().clientHeight - box.offsetHeight - y));
      }
      for (const node of hit && !multi.has(hit.node) ? [hit.node] : multi) {
        const box = members.get(node);
        if (!box) continue;
        const x = box.x - scene.metrics.width / 2;
        origins.set(graphVertex2(graph, String(node[options.nodeId])), [x, box.y]);
        minX = Math.max(minX, -x);
        minY = Math.max(minY, -box.y);
      }
      drag = {
        id: event.pointerId,
        vertex,
        start,
        layout: input.layout(),
        origins,
        boxes,
        minX,
        minY,
        maxX,
        maxY,
        dx: 0,
        dy: 0,
        moved: false,
        blocked: false
      };
    }, true);
    on("pointermove", (event) => {
      const current = drag;
      if (!current || current.id !== event.pointerId) return;
      event.stopImmediatePropagation();
      const point = pointerPoint(event);
      if (!current.moved && Math.hypot(point.x - current.start.x, point.y - current.start.y) < 4) return;
      current.moved = true;
      view.classList.add("graph-dragging");
      hover();
      if (frame !== void 0) win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => {
        frame = void 0;
        update2(current, point);
      });
    }, true);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) on(type, finish2, true);
    signal.addEventListener("abort", () => {
      if (frame !== void 0) win.cancelAnimationFrame(frame);
      if (drag && view.hasPointerCapture(drag.id)) view.releasePointerCapture(drag.id);
      drag = void 0;
    }, { once: true });
  }
  if (options.draggable || options.sortableSiblings) {
    let cancel2 = function() {
      marker.style.display = "none";
      if (drag && view.hasPointerCapture(drag.id)) view.releasePointerCapture(drag.id);
      drag = void 0;
    };
    var cancel = cancel2;
    const marker = view.ownerDocument.createElement("div");
    Object.assign(marker.style, {
      position: "absolute",
      pointerEvents: "none",
      display: "none",
      boxSizing: "border-box",
      zIndex: "2",
      color: input.markerColor
    });
    view.appendChild(marker);
    let drag;
    signal.addEventListener("abort", () => {
      cancel2();
      marker.remove();
    }, { once: true });
    on("pointerdown", (event) => {
      if (drag || event.button !== 0 || isElementNode2(event.target) && (controls.contains(event.target) || event.target.closest(editingControl2))) return;
      const source = hitAt(pointerPoint(event));
      if (!source || !input.familyCount && (!source.parent || source.node === input.layout().node) || input.familyCount && !source.parent && input.layout().node === source.node && input.familyCount === 1) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if (event.isTrusted) view.setPointerCapture(event.pointerId);
      drag = { source, layout: input.layout(), id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    }, true);
    on("pointermove", (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      event.stopImmediatePropagation();
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
      drag.moved = true;
      hover();
      const drop = destination(drag.source, event);
      marker.style.display = drop ? "block" : "none";
      if (!drop) return;
      positionOverlay(marker, drop.target, 0);
      const { width, height } = scene.metrics;
      Object.assign(marker.style, {
        transformOrigin: "0 0",
        width: `${width}px`,
        height: `${height}px`,
        border: "none"
      });
      marker.style.setProperty(drop.position ? "border-" + drop.marker : "border", "3px solid currentColor");
    }, true);
    on("pointerup", (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      event.stopImmediatePropagation();
      const { source, moved, layout: startLayout } = drag;
      cancel2();
      if (input.layout() !== startLayout) return;
      if (!moved) return select(source.node);
      const drop = destination(source, event);
      if (!drop) return;
      input.drop(source, drop, startLayout);
    }, true);
    for (const type of ["pointercancel", "lostpointercapture"]) {
      on(type, (event) => {
        if (drag?.id === event.pointerId) cancel2();
      });
    }
    on("keydown", (event) => {
      if (event.key === "Escape") cancel2();
    });
  }
  on("pointermove", (event) => {
    if (event.buttons) return;
    hover(hitAt(pointerPoint(event)));
  });
  on("pointerleave", () => hover());
  on("wheel", () => hover(), { passive: true });
}
var init_CanvasInteraction = __esm({
  "src/renderers/CanvasInteraction.ts"() {
    "use strict";
    init_CanvasView();
  }
});

// src/layout/LayoutEngine.ts
function computeLayout(scene, input, previous) {
  scene.invalidateIndex();
  const { members, links, graphLines, dashedLines, graphTargets, legendItems, leafGroups } = scene;
  const { width, height, row, column, indent, gutter, grid, levelGap } = scene.metrics;
  const {
    root,
    graph,
    layoutGraph,
    family,
    groupsView,
    options,
    visibility,
    compactAt,
    isClosed,
    childrenOfNode: childrenOfNode2,
    isFamilySource: isFamilySource2,
    compactColumns: compactColumns2,
    familyColumns: familyColumns2
  } = input;
  const { hiddenPeers, filtered, path: isolated } = visibility;
  function measure(node, level, parent2, shallow = false, old) {
    if (old && old.node === node && old.level === level && old.parent?.vertical === parent2?.vertical && old.parent?.compact === parent2?.compact) {
      old.parent = parent2;
      return old;
    }
    const children2 = !shallow && (filtered.has(node) || input.include) ? childrenOfNode2(node).filter((child) => !hiddenPeers.has(child) && (!input.include || input.include(child))) : node.children;
    const vertical = !!(parent2?.vertical || node.hybrid || node.vertical || options.verticalLevel && level + 1 >= options.verticalLevel);
    const compact = !vertical && compactAt(node, level, !!parent2?.compact, parent2?.node);
    const closed = isClosed(node, level, compact);
    const box = { node, parent: parent2, level, x: 0, y: 0, width: column, height, vertical, compact, closed, children: [] };
    if (shallow || !children2?.length || closed) return box;
    if (isFamilySource2(children2)) throw new TypeError("Canvas requires a tree, not family rows");
    if (leafGroups.has(node) || children2.every((child) => !child.children?.length)) {
      if (!filtered.has(node) && !input.include) leafGroups.add(node);
      box.leaves = children2;
      if (compact) {
        box.columns = compactColumns2(children2.length);
        box.width = column * box.columns;
        box.height = height + row * Math.floor(children2.length / box.columns);
        return box;
      }
      box.width = vertical ? column : column * children2.length;
      box.height += vertical ? levelGap + row * (children2.length - 1) : levelGap;
      return box;
    }
    if (compact) {
      const columns = box.columns = compactColumns2(children2.length);
      const widths = Array(columns).fill(column);
      const heights = Array(Math.ceil((children2.length + 1) / columns)).fill(height);
      children2.forEach((child, i) => {
        const sub = measure(child, level + 1, box, false, old?.children[i]);
        const col = (i + 1) % columns, line = Math.floor((i + 1) / columns);
        widths[col] = Math.max(widths[col], sub.width);
        heights[line] = Math.max(heights[line], sub.height);
        box.children.push(sub);
      });
      box.width = box.height = 0;
      widths.forEach((size, i) => {
        widths[i] = box.width;
        box.width += size;
      });
      heights.forEach((size, i) => {
        heights[i] = box.height;
        box.height += size + 2 * gutter;
      });
      box.height -= 2 * gutter;
      box.children.forEach((sub, i) => {
        sub.x = widths[(i + 1) % columns];
        sub.y = heights[Math.floor((i + 1) / columns)];
      });
      return box;
    }
    let offset = 0;
    for (const child of children2) {
      const sub = measure(child, level + 1, box, false, old?.children[box.children.length]);
      if (vertical) {
        sub.x = indent;
        sub.y = levelGap + offset;
        offset += sub.height + row - height;
        box.width = Math.max(box.width, indent + sub.width);
        box.height = sub.y + sub.height;
      } else {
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
  function measureGraph(data, geometry) {
    const { slots, ranks, routes, gaps } = geometry;
    const visible = visibleGraph(data, options.visibleLevel);
    if (input.include) {
      for (const v of visible) if (!input.include(v.data)) visible.delete(v);
    }
    members.clear();
    graphLines.length = 0;
    dashedLines.length = 0;
    for (const slot of slots.values()) {
      slot.width = width;
      slot.height = height;
    }
    const span = input.positionedSpan ?? positionGraphRanks(ranks);
    const tops = [0];
    for (const [rank, hops] of gaps.entries()) {
      const tracks = [];
      for (const hop of hops) {
        const { a, b } = hop;
        const port = (slot, neighbors, other) => slot.vertex ? slot.x + (neighbors.indexOf(other) - (neighbors.length - 1) / 2) * Math.min(10, width / (neighbors.length + 1)) : slot.x;
        hop.start = port(a, a.down, b);
        hop.end = port(b, b.up, a);
        const left = Math.min(hop.start, hop.end);
        const free = tracks.findIndex((right) => right + 5 < left);
        hop.track = free < 0 ? tracks.length : free;
        tracks[hop.track] = Math.max(hop.start, hop.end);
      }
      tops.push(tops[rank] + height + 30 + tracks.length * 8);
    }
    const baseRects = /* @__PURE__ */ new Map();
    const paths = [];
    for (const vertex of visible) {
      const slot = slots.get(vertex);
      const box = measure(vertex.data, vertex.rank + 1, void 0, true);
      box.x = slot.x;
      box.y = tops[slot.rank];
      box.closed = vertex.collapsed;
      members.set(vertex.data, box);
      baseRects.set(vertex, [box.x - width / 2, box.y, box.x + width / 2, box.y + height]);
    }
    for (const { from, to, hops, edge } of routes) {
      if (!visible.has(from) || !visible.has(to) || from.collapsed) continue;
      const points = [[hops[0].start, tops[from.rank] + height]];
      for (const h of hops) {
        const y = tops[h.a.rank] + height + 16 + h.track * 8;
        points.push([h.start, y], [h.end, y], [h.end, tops[h.b.rank]]);
      }
      const dashed = edge.kind !== void 0 && geometry.legend.get(edge.kind)?.dashed;
      paths.push({ from, to, edge, dashed: !!dashed, route: points });
    }
    const result = measure(root, 1, void 0, true);
    scene.previewGraph = (preview) => {
      const movable = options.graphDraggable || options.graphClipboard;
      const placement = movable && (preview || [...visible].some((v) => v.data.graphPosition)) ? placeGraph(baseRects, paths, options.graphDraggable === "horizontal", preview) : void 0;
      if (preview && !placement) return false;
      scene.blocked = !!movable && !placement && [...visible].some((v) => v.data.graphPosition);
      scene.invalidateIndex();
      let depth = height, graphWidth = Math.max(width, span);
      for (const [vertex, [l, t, r, b]] of placement?.layout ?? baseRects) {
        const box = members.get(vertex.data);
        box.x = l + width / 2;
        box.y = t;
        graphWidth = Math.max(graphWidth, r);
        depth = Math.max(depth, b);
      }
      scene.routeRevision++;
      graphLines.length = dashedLines.length = 0;
      graphTargets.clear();
      for (const path of paths) {
        const points = placement?.routes.get(path) ?? path.route;
        if (options.contextMenu) graphTargets.set(points, path.edge);
        (path.dashed ? dashedLines : graphLines).push(points);
        if (placement) for (const [x, y] of points) {
          if (x >= graphWidth) graphWidth = x + 2;
          if (y >= depth) depth = y + 2;
        }
      }
      result.width = graphWidth;
      result.height = positionLegend(graphWidth, depth);
      return true;
    };
    scene.previewGraph();
    return result;
  }
  function positionLegend(graphWidth, depth) {
    if (legendItems.length) depth += 10;
    for (let i = 0; i < legendItems.length; ) {
      const first = i;
      let used = Math.min(graphWidth, legendItems[i++].width);
      while (i < legendItems.length && used + 16 + legendItems[i].width <= graphWidth) {
        used += 16 + legendItems[i++].width;
      }
      let x = (graphWidth - used) / 2;
      for (let j = first; j < i; j++) {
        legendItems[j].x = x;
        legendItems[j].y = depth + 10;
        x += legendItems[j].width + 16;
      }
      depth += 20;
    }
    return depth;
  }
  function measureFamily2(groups) {
    members.clear();
    links.length = 0;
    function groupRow(group, level, parent3) {
      const boxes = group.map((node) => measure(node, level, parent3, true));
      const descendants = boxes.map((box) => {
        const children2 = box.node.children;
        if (box.closed || !children2?.length || !isFamilySource2(children2)) return;
        return forest(children2, level + 1, box);
      });
      const couple = boxes.length === 2 && descendants.filter(Boolean).length <= 1;
      let span = 0, depth = height;
      boxes.forEach((box, i) => {
        const sub = descendants[i];
        const space = Math.max(column, sub?.width ?? 0);
        box.x = span + space / 2;
        span += space;
        if (sub) depth = Math.max(depth, levelGap + sub.height);
      });
      if (couple) {
        span = Math.max(2 * column, descendants[0]?.width ?? 0, descendants[1]?.width ?? 0);
        boxes[0].x = (span - column) / 2;
        boxes[1].x = (span + column) / 2;
      }
      return { boxes, width: span, height: depth, descendants, x: 0, y: 0 };
    }
    function forest(rows, level, parent3) {
      const units = rows.filter((group) => !hiddenPeers.has(group[0])).map((group) => input.include ? group.filter(input.include) : group).filter((group) => group.length).map((group) => groupRow(group, level, parent3));
      const columns = familyColumns2(units.length, !!parent3?.vertical, !!parent3?.compact);
      const stacked = columns < units.length;
      const widths = Array(columns).fill(0);
      units.forEach((unit, i) => {
        widths[i % columns] = Math.max(widths[i % columns], unit.width);
      });
      let span = stacked ? grid : 0;
      const starts = widths.map((w) => {
        const x = span;
        span += w;
        return x;
      });
      let y = 0, depth = 0;
      units.forEach((unit, i) => {
        const col = i % columns;
        if (i && !col) y = depth + levelGap - height;
        unit.x = starts[col] + (widths[col] - unit.width) / 2;
        unit.y = y;
        depth = Math.max(depth, y + unit.height);
      });
      return { units, width: span, height: depth, stacked };
    }
    function place(tree2, start, top, source) {
      const spine = start + grid / 2;
      const firstSplit = top - (levelGap - height) / 2;
      if (source !== void 0 && tree2.stacked) {
        links.push(
          { x: source, y: top - levelGap + height / 2, endX: source, endY: firstSplit },
          { x: source, y: firstSplit, endX: spine, endY: firstSplit },
          { x: spine, y: firstSplit, endX: spine, endY: firstSplit + tree2.units[tree2.units.length - 1].y }
        );
      }
      for (const unit of tree2.units) {
        const left = start + unit.x, y = top + unit.y;
        const { boxes, descendants } = unit;
        for (const box of boxes) {
          box.x += left;
          box.y = y;
          members.set(box.node, box);
        }
        const first2 = boxes[0], last = boxes[boxes.length - 1];
        if (first2 !== last) links.push({ x: first2.x, y: y + height / 2, endX: last.x, endY: y + height / 2 });
        if (source !== void 0) {
          const child = boxes.find((box) => !box.node.outsider) ?? first2;
          const split = y - (levelGap - height) / 2;
          if (!tree2.stacked) links.push({ x: source, y: y - levelGap + height / 2, endX: source, endY: split });
          links.push(
            { x: tree2.stacked ? spine : source, y: split, endX: child.x, endY: split },
            { x: child.x, y: split, endX: child.x, endY: y }
          );
        }
        descendants.forEach((sub, i) => {
          if (!sub) return;
          const origin = boxes.length === 2 && !descendants[1 - i] ? left + unit.width / 2 : boxes[i].x;
          place(sub, origin - sub.width / 2, y + levelGap, origin);
        });
      }
    }
    if (!groupsView) throw new Error("Family layout requires grouped visibility");
    const anchor = groupsView.top();
    let parent2;
    if (isolated.length) {
      for (let i = 0; i < isolated.length - 1; i++) parent2 = measure(isolated[i], i + 1, parent2, true);
      const { groups: generation, index } = groupsView.generation(anchor);
      groups = [generation[index]];
    }
    const tree = forest(groups, isolated.length || 1, parent2);
    place(tree, 0, 0);
    const first = members.get(anchor) ?? members.values().next().value ?? measure(anchor, 1, void 0, true);
    return { ...first, vertical: false, compact: false, width: tree.width || column, height: tree.height || height };
  }
  if (graph && layoutGraph) return measureGraph(graph, layoutGraph);
  if (family) return measureFamily2(family);
  if (!isolated.length) return measure(root, 1, void 0, false, previous);
  let parent;
  for (let i = 0; i < isolated.length - 1; i++) parent = measure(isolated[i], i + 1, parent, true);
  return measure(isolated[isolated.length - 1], isolated.length, parent);
}
var LayoutScene;
var init_LayoutEngine = __esm({
  "src/layout/LayoutEngine.ts"() {
    "use strict";
    init_GraphGeometry();
    LayoutScene = class {
      constructor(kind, metrics) {
        this.kind = kind;
        this.metrics = metrics;
        this.members = /* @__PURE__ */ new Map();
        this.links = [];
        this.graphLines = [];
        this.routeRevision = 0;
        this.dashedLines = [];
        this.graphTargets = /* @__PURE__ */ new Map();
        this.legendItems = [];
        this.leafGroups = /* @__PURE__ */ new WeakSet();
        this.order = /* @__PURE__ */ new WeakMap();
        this.blocked = false;
        this.center = (box) => box.vertical || box.compact ? this.metrics.column / 2 : box.width / 2;
      }
      invalidateIndex() {
        this.buckets = void 0;
      }
      // Index card centers once per placement. Expand queries to include the card and hit gutter.
      query(left, top, right, bottom) {
        const { width, height, gutter, column, row } = this.metrics;
        if (this.members.size < 64 || !(column > 0 && row > 0)) return this.members.values();
        const col = (x) => Math.floor(x / column);
        const line = (y) => Math.floor(y / row);
        const x0 = col(left - width / 2 - gutter), x1 = col(right + width / 2 + gutter);
        const y0 = line(top - height - gutter), y1 = line(bottom + gutter);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) >= this.members.size || ![x0, x1, y0, y1].every(Number.isSafeInteger)) return this.members.values();
        if (!this.buckets) {
          this.buckets = /* @__PURE__ */ new Map();
          let index = 0;
          for (const box of this.members.values()) {
            const x = col(box.x), y = line(box.y);
            let cells = this.buckets.get(x);
            if (!cells) this.buckets.set(x, cells = /* @__PURE__ */ new Map());
            let cell = cells.get(y);
            if (!cell) cells.set(y, cell = []);
            cell.push(box);
            this.order.set(box, index++);
          }
        }
        const hits = [];
        for (let x = x0; x <= x1; x++) {
          const cells = this.buckets.get(x);
          if (!cells) continue;
          for (let y = y0; y <= y1; y++) {
            const cell = cells.get(y);
            if (cell) for (const box of cell) hits.push(box);
          }
        }
        return hits.sort((a, b) => this.order.get(a) - this.order.get(b));
      }
    };
  }
});

// src/layout/TreeWorker.ts
function measureFamily(data, measure, columns) {
  const root = data.groups[0][0];
  const members = /* @__PURE__ */ new Map();
  const links = [];
  const scene = { metrics: data.metrics, members, links, invalidateIndex() {
  } };
  const box = measure(scene, {
    root,
    family: data.groups,
    groupsView: { top: () => root, generation: () => ({ groups: data.groups, index: 0 }) },
    options: { visibleLevel: Infinity },
    visibility: { filtered: /* @__PURE__ */ new Set(), hiddenPeers: /* @__PURE__ */ new WeakSet(), path: [] },
    compactAt: (node) => !!node.compact,
    isClosed: (node) => !!node.collapsed,
    compactColumns: () => 1,
    isFamilySource: (rows) => Array.isArray(rows[0]),
    childrenOfNode: () => [],
    familyColumns: columns
  });
  for (const item of members.values()) delete item.node.children;
  return { box, members: [...members.values()], links };
}
function startFamilyWorker(scheduler, scene, groups, compactAt, closed, verticalLevel, current, done, include) {
  const records = [];
  function pack(rows, level, parent, owner) {
    return rows.map((group) => (include ? group.filter(include) : group).map((node) => {
      const vertical = !!(parent?.vertical || node.hybrid || node.vertical || verticalLevel && level + 1 >= verticalLevel);
      const compact = !vertical && compactAt(node, level, !!parent?.compact, owner);
      const result = {
        id: records.push(node) - 1,
        vertical,
        compact,
        outsider: !!node.outsider,
        collapsed: closed(node, level, compact)
      };
      if (!result.collapsed && node.children?.length && Array.isArray(node.children[0])) {
        result.children = pack(node.children, level + 1, result, node);
      }
      return result;
    })).filter((group) => group.length);
  }
  const input = { groups: pack(groups, 1), metrics: scene.metrics };
  if (!input.groups.length) return done();
  const code = `self.onmessage=e=>self.postMessage((${measureFamily})(e.data,${computeLayout},${familyColumns}))`;
  scheduler.run(code, input, (result, error) => {
    if (!result || !current()) return done(void 0, error);
    result.box.node = records[Number(result.box.node.id)];
    scene.invalidateIndex();
    scene.members.clear();
    for (const item of result.members) {
      item.node = records[Number(item.node.id)];
      scene.members.set(item.node, item);
    }
    scene.links.length = 0;
    for (const link of result.links) scene.links.push(link);
    done(result.box);
  });
}
function measurePackedTree(data, measure) {
  const runs = /* @__PURE__ */ new WeakSet();
  function expand(branch) {
    const node = { compact: branch.compact, vertical: branch.vertical, collapsed: branch.closed };
    if (branch.count) {
      node.children = new Array(branch.count);
      runs.add(node);
    } else if (branch.children) node.children = branch.children.map(expand);
    return node;
  }
  const root = expand(data.root);
  const scene = { metrics: data.metrics, leafGroups: runs, invalidateIndex() {
  } };
  const box = measure(scene, {
    root,
    options: { visibleLevel: Infinity },
    visibility: { filtered: /* @__PURE__ */ new Set(), hiddenPeers: /* @__PURE__ */ new WeakSet(), path: [] },
    compactAt: (node) => !!node.compact,
    isClosed: (node) => !!node.collapsed,
    compactColumns: (n) => Math.floor(Math.sqrt(n + 1)),
    isFamilySource: (rows) => Array.isArray(rows[0]),
    childrenOfNode: () => [],
    familyColumns: () => 1
  });
  function strip(item) {
    item.node = {};
    delete item.leaves;
    delete item.parent;
    item.children.forEach(strip);
  }
  strip(box);
  return box;
}
function startTreeWorker(scheduler, metrics, root, compactAt, closed, verticalLevel, done, include) {
  const subsets = include && /* @__PURE__ */ new WeakMap();
  function pack(node, level, parent, owner) {
    const vertical = !!(parent?.vertical || node.hybrid || node.vertical || verticalLevel && level + 1 >= verticalLevel);
    const compact = !vertical && compactAt(node, level, !!parent?.compact, owner);
    const result = { vertical, compact, closed: closed(node, level, compact) };
    const children2 = include && !result.closed ? node.children?.filter(include) : node.children;
    if (children2 && subsets) subsets.set(node, children2);
    if (!result.closed && children2?.length) {
      if (children2.every((child) => !Array.isArray(child) && !child.children?.length)) result.count = children2.length;
      else result.children = children2.map((child) => {
        if (Array.isArray(child)) throw new TypeError("Expected ordinary tree children");
        return pack(child, level + 1, result, node);
      });
    }
    return result;
  }
  function attach(box, node, parent) {
    box.node = node;
    box.parent = parent;
    if (box.closed || !node.children?.length) return;
    const children2 = subsets?.get(node) ?? node.children;
    if (!box.children.length) box.leaves = children2;
    else box.children.forEach((child, i) => attach(child, children2[i], box));
  }
  const input = { metrics, root: pack(root, 1) };
  const code = `self.onmessage=e=>self.postMessage((${measurePackedTree})(e.data,${computeLayout}))`;
  scheduler.run(code, input, (box, error) => {
    if (box) attach(box, root);
    done(box, error);
  });
}
var init_TreeWorker = __esm({
  "src/layout/TreeWorker.ts"() {
    "use strict";
    init_LayoutEngine();
    init_LayoutRules();
  }
});

// src/layout/WorkerScheduler.ts
var WorkerScheduler;
var init_WorkerScheduler = __esm({
  "src/layout/WorkerScheduler.ts"() {
    "use strict";
    WorkerScheduler = class {
      constructor(win, signal) {
        this.win = win;
        this.signal = signal;
        signal.addEventListener("abort", () => this.cancel?.(), { once: true });
      }
      invalidate() {
        this.cancel?.();
      }
      run(script, input, done) {
        this.cancel?.();
        if (this.signal.aborted) return;
        const win = this.win;
        let worker, url, timer;
        const cancel = () => {
          if (this.cancel !== cancel) return;
          this.cancel = void 0;
          if (timer !== void 0) win.clearTimeout(timer);
          worker?.terminate();
          if (url) win.URL.revokeObjectURL(url);
        };
        const finish = (result, error) => {
          if (this.cancel !== cancel) return;
          cancel();
          done(result, error);
        };
        this.cancel = cancel;
        try {
          url = win.URL.createObjectURL(new win.Blob([script], { type: "text/javascript" }));
          worker = new win.Worker(url);
          worker.onmessage = (event) => finish(event.data);
          worker.onerror = (event) => {
            event.preventDefault();
            finish(void 0, event.message || "Worker layout failed");
          };
          worker.onmessageerror = () => finish(void 0, "Cannot deserialize layout result");
          timer = win.setTimeout(() => finish(void 0, "Worker layout timed out"), 3e4);
          worker.postMessage(input);
        } catch (error) {
          if (this.cancel !== cancel) throw error;
          finish(void 0, error);
        }
      }
    };
  }
});

// src/renderers/CanvasPaint.ts
function canvasCardPainter(ctx, frame, avatars, css) {
  const { base, width, height, faceWidth, faceHeight, lineHeight, fontFamily, project, jobs } = frame;
  const line = css("line-color", "#3a695e");
  const text = css("node-color", "#173c36");
  const paper = css("node-background", "#fff");
  const branch = css("branch-background", paper);
  const head = css("root-background", paper);
  const headText = css("root-color", text);
  const contentText = css("node-content-color", text);
  const headContent = css("root-content-color", contentText);
  const highlight = css("hover-color", "#d7eae1");
  const focus = css("selected-color", "#bfdccd");
  const shadow = css("node-shadow", "").match(/rgba?\([^)]+\)/)?.[0] || "transparent";
  function avatarAt(src, cx, cy, size, rounding) {
    const avatar = avatars.get(src, frame.interactive);
    const radius = size / 2;
    const draw = () => {
      ctx.save();
      ctx.setTransform(base);
      ctx.beginPath();
      ctx.roundRect(cx - radius, cy - radius, size, size, rounding ?? radius);
      ctx.clip();
      if (avatar.loaded) {
        const { naturalWidth: w, naturalHeight: h } = avatar.image;
        const side = Math.min(w, h);
        ctx.drawImage(
          avatar.image,
          (w - side) / 2,
          (h - side) / 2,
          side,
          side,
          cx - radius,
          cy - radius,
          size,
          size
        );
      } else {
        ctx.fillStyle = "#94a3b8";
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(cx, cy - radius / 4, radius / 3, 0, 2 * Math.PI);
        ctx.moveTo(cx - radius * 0.8, cy + radius);
        ctx.arc(cx, cy + radius, radius * 0.8, Math.PI, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
    };
    if (jobs) jobs.push(avatar.ready.then(draw));
    else draw();
  }
  function paintCard(x, y, root, parent, selected, active, colors, face) {
    const surface = describeSurface(colors, active, selected);
    ctx.fillStyle = frame.overview ? line : surface.fill ?? (selected ? focus : active ? highlight : root ? head : parent ? branch : paper);
    if (!face) {
      if (frame.overview) {
        const card = overviewCard(x - width / 2, y, width, height, line);
        ctx.fillStyle = card.color;
        ctx.fillRect(card.x, card.y, card.width, card.height);
      } else ctx.fillRect(x - width / 2, y, width, height);
      return;
    }
    ctx.save();
    ctx.shadowColor = surface.shadow ?? shadow;
    ctx.shadowBlur = surface.blur * base.a;
    ctx.shadowOffsetY = surface.offset * base.d;
    if (surface.radius || surface.stroke || surface.width) {
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y, width, height, surface.radius ?? 0);
      ctx.fill();
      if (surface.width && surface.width > 0) {
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = surface.stroke ?? line;
        ctx.lineWidth = surface.width;
        ctx.setLineDash([]);
        ctx.stroke();
      }
    } else ctx.fillRect(x - width / 2, y, width, height);
    ctx.shadowColor = "transparent";
    if (project) {
      const point = project(x, y + height / 2);
      ctx.setTransform(base);
      x = point.x;
      y = point.y - faceHeight / 2;
    }
    ctx.fillStyle = colors?.color ?? (root ? headText : text);
    ctx.font = `${colors?.fontWeight ?? "bold"} ${colors?.fontSize ?? 12}px ${colors?.fontFamily ?? fontFamily}`;
    drawParts(face, colors, faceWidth, faceHeight, lineHeight, parent, (value) => ctx.measureText(value).width, (part) => {
      const left = x - faceWidth / 2 + part.x, top = y + part.y;
      switch (part.kind) {
        case "image":
          return avatarAt(part.src, left, top, part.size, part.radius);
        case "text":
          if (part.role === "content") {
            ctx.font = `${colors?.fontWeight ?? "normal"} ${colors?.fontSize ?? 11}px ${colors?.fontFamily ?? fontFamily}`;
            ctx.fillStyle = part.color ?? (root ? headContent : contentText);
          }
          ctx.textAlign = part.align;
          ctx.fillText(part.value, left, top, part.width);
          ctx.textAlign = "center";
          break;
        case "status":
          ctx.save();
          ctx.fillStyle = part.color;
          ctx.beginPath();
          ctx.arc(left, top, part.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        case "parent":
          for (let i = -1; i <= 1; i++) ctx.fillRect(left, top - 1 + i * 4, 8, 2);
          break;
        case "badge":
          ctx.font = `10px ${fontFamily}`;
          ctx.fillStyle = part.fill ?? line;
          ctx.fillRect(left, top, part.width, part.height);
          ctx.fillStyle = part.color ?? paper;
          ctx.fillText(part.value, left + part.width / 2, top + part.height / 2, part.width - 4);
          break;
      }
    });
    ctx.restore();
  }
  return { paintCard, line, text };
}
var CanvasAvatarCache;
var init_CanvasPaint = __esm({
  "src/renderers/CanvasPaint.ts"() {
    "use strict";
    init_Drawing();
    CanvasAvatarCache = class {
      constructor(view, repaint) {
        this.view = view;
        this.repaint = repaint;
        this.entries = /* @__PURE__ */ new Map();
        this.pending = /* @__PURE__ */ new Set();
        this.visible = /* @__PURE__ */ new Set();
      }
      beginFrame() {
        this.visible.clear();
      }
      get(src, interactive) {
        if (interactive) this.visible.add(src);
        const cached = this.entries.get(src);
        if (cached) return cached;
        const win = this.view.ownerDocument.defaultView;
        if (!win) throw new Error("Canvas avatars need a browser window");
        const image = this.view.ownerDocument.createElement("img");
        image.crossOrigin = "anonymous";
        const entry = { image, loaded: false, ready: new Promise((resolve) => {
          const cancel = () => finish(false, true);
          const finish = (loaded, cancelled = false) => {
            image.onload = image.onerror = null;
            win.clearTimeout(timer);
            this.pending.delete(cancel);
            if (!loaded) image.removeAttribute("src");
            entry.loaded = loaded;
            resolve();
            if (cancelled) return;
            if (this.visible.has(src)) this.repaint();
            if (!loaded) this.view.dispatchEvent(new win.CustomEvent("avatarerror.orgchart", { bubbles: true, detail: { src } }));
          };
          const timer = win.setTimeout(() => finish(false), 1e4);
          this.pending.add(cancel);
          image.onload = () => finish(!!image.naturalWidth && !!image.naturalHeight);
          image.onerror = () => finish(false);
        }) };
        this.entries.set(src, entry);
        image.src = src;
        return entry;
      }
      trim() {
        for (const src of this.entries.keys()) {
          if (this.entries.size <= 256) break;
          if (!this.visible.has(src)) this.entries.delete(src);
        }
      }
      destroy() {
        for (const cancel of this.pending) cancel();
        this.visible.clear();
        this.entries.clear();
      }
    };
  }
});

// src/renderers/CanvasRenderer.ts
var CanvasRenderer;
var init_CanvasRenderer = __esm({
  "src/renderers/CanvasRenderer.ts"() {
    "use strict";
    init_CanvasView();
    init_CanvasPaint();
    init_GraphGeometry();
    init_CanvasConnections();
    init_Drawing();
    CanvasRenderer = class {
      constructor(view, ui, projection, options, wheelScale2, onTheme) {
        this.view = view;
        this.ui = ui;
        this.projection = projection;
        const win = view.ownerDocument.defaultView;
        if (!win) throw new Error("Canvas needs a browser window");
        this.lifetime = new win.AbortController();
        this.engine = new ui.Leafer({
          view,
          type: "design",
          move: { drag: options.pan, disabled: !options.pan },
          wheel: { getScale: wheelScale2, disabled: !options.zoom },
          zoom: { min: options.zoomoutLimit, max: options.zoominLimit, disabled: !options.zoom }
        });
        this.camera = new CanvasViewport(view, this.engine.zoomLayer, projection);
        this.theme = new win.MutationObserver(onTheme);
        this.theme.observe(view.ownerDocument.documentElement, { attributes: true, attributeFilter: ["data-oc-theme"] });
      }
      get signal() {
        return this.lifetime.signal;
      }
      repaintCard(point, width, height) {
        const { scaleX } = this.engine.zoomLayer;
        const { x, y } = this.camera.local(point);
        const w = (width + 40) * scaleX, h = (height + 40) * scaleX;
        this.engine.forceRender({ x: x - w / 2, y: y - h / 2, width: w, height: h });
      }
      attachLayer(size, draw) {
        class SceneLayer extends this.ui.Rect {
          __draw(canvas2, options) {
            draw(canvas2.context, options?.bounds);
          }
        }
        const layer = new SceneLayer({ ...size, hittable: false });
        this.engine.add(layer);
        return layer;
      }
      paint(ctx, scene, layout, frame, card) {
        const { scale, interactive, overview, clip, fontFamily, legendFont } = frame;
        const { grid, gutter, width, height } = scene.metrics;
        const { project, unproject, axes } = this.projection;
        const base = ctx.getTransform();
        const { a, d, e, f } = base;
        const margin = 20 * scale;
        const start = clip ? this.camera.logical(clip.x - margin, clip.y - margin) : unproject({ x: (-e - margin) / a, y: (-f - margin) / d });
        const end = clip ? this.camera.logical(clip.x + clip.width + margin, clip.y + clip.height + margin) : unproject({ x: (ctx.canvas.width - e + margin) / a, y: (ctx.canvas.height - f + margin) / d });
        const left = Math.min(start.x, end.x), right = Math.max(start.x, end.x);
        const top = Math.min(start.y, end.y), bottom = Math.max(start.y, end.y);
        const labels = !overview && scale >= 0.5;
        const { paintCard, line, text } = canvasCardPainter(ctx, {
          ...frame,
          base,
          width,
          height,
          project: frame.upright ? void 0 : project
        }, frame.avatars, frame.css);
        if (interactive) {
          const viewport = this.engine.zoomLayer;
          let step = grid * scale;
          while (step > 0 && step < 8) step *= 5;
          this.view.style.backgroundSize = `${step * 5}px ${step * 5}px, ${step * 5}px ${step * 5}px, ${step}px ${step}px, ${step}px ${step}px`;
          this.view.style.backgroundPosition = `${viewport.x}px ${viewport.y - (grid * 3 + gutter) * scale}px`;
        }
        ctx.save();
        try {
          const origin = project(0, 0);
          ctx.transform(...axes, origin.x, origin.y);
          ctx.font = `bold 12px ${fontFamily}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.strokeStyle = frame.connector?.color ?? line;
          ctx.lineWidth = frame.connector?.width ?? defaultConnectorWidth;
          if (frame.connector?.dashed) ctx.setLineDash(graphDash);
          drawCanvasScene(
            ctx,
            scene,
            layout,
            { connector: frame.connector, left, right, top, bottom, scale, labels, line, text, legendFont },
            (node, x, y, level, parent) => {
              if (y + height < top || y > bottom || x + width / 2 < left || x - width / 2 > right) return;
              card(paintCard, labels, node, x, y, level, parent);
            }
          );
        } finally {
          ctx.restore();
        }
      }
      ready(callback) {
        this.engine.once(this.ui.LeaferEvent.VIEW_READY, () => {
          if (!this.signal.aborted && this.view.isConnected) callback();
        });
      }
      configure(next) {
        const { config } = this.engine;
        Object.assign(config.move, { drag: next.pan, disabled: !next.pan });
        config.wheel.disabled = !next.zoom;
        Object.assign(config.zoom, { disabled: !next.zoom, min: next.zoomoutLimit, max: next.zoominLimit });
      }
      destroy(cards, avatars) {
        if (this.signal.aborted) return;
        this.lifetime.abort();
        this.theme.disconnect();
        try {
          cards.destroy();
        } finally {
          avatars.destroy();
          this.engine.destroy();
        }
      }
    };
  }
});

// src/renderers/DOMFamily.ts
function applyFamilyVisibility(chart) {
  const rows = chart.tree?.family, view = chart.tree?.groupsView;
  if (!chart.chart || !rows || !view) return;
  const { path, hiddenPeers } = view.visibility;
  for (const el of findAll(chart.chart, ".family-filtered")) el.classList.remove("hidden", "family-filtered");
  for (const el of findAll(chart.chart, ".family-isolated")) el.classList.remove("isAncestorsCollapsed", "family-isolated");
  function hide(el) {
    if (el && !el.classList.contains("hidden")) el.classList.add("hidden", "family-filtered");
  }
  function visit(groups, depth) {
    const owner = path[depth];
    for (const group of groups) {
      for (const member of group) {
        const card = chart.nodeIndex.get(member);
        const wrapper = card?.closest(".hierarchy");
        if (hiddenPeers.has(member) || owner && !group.includes(owner)) {
          hide(wrapper);
          continue;
        }
        if (owner && depth < path.length - 1) {
          if (member !== owner && group.length !== 2) hide(wrapper);
          else hide(card);
          if (member !== owner) {
            if (wrapper) for (const layer of findAll(wrapper, ":scope > .nodes")) {
              if (getState(layer, "parentData") === member) hide(layer);
            }
            continue;
          }
        } else if (owner) wrapper?.classList.add("isAncestorsCollapsed", "family-isolated");
        if (member.children?.length && isFamilySource(member.children)) visit(member.children, depth + 1);
      }
    }
  }
  visit(rows, 0);
  for (const layer of findAll(chart.chart, ".nodes.family-stack, .nodes.compact-family")) {
    const children2 = getState(layer, "parentData")?.children;
    if (children2 && isFamilySource(children2)) placeFamilyGroups(chart, layer, children2);
  }
  chart.refreshNodeControls();
  chart.scheduleMinimapUpdate(true);
}
function placeFamilyGroups(chart, layer, groups) {
  const units = groups.map((group) => {
    const wrappers = /* @__PURE__ */ new Set();
    for (const member of group) {
      const wrapper = chart.nodeIndex.get(member)?.closest(".hierarchy");
      if (wrapper && !wrapper.classList.contains("hidden")) wrappers.add(wrapper);
    }
    return [...wrappers];
  }).filter((unit) => unit.length);
  if (!units.length) return;
  const columns = familyColumns(units.length, layer.classList.contains("family-stack"), true);
  const tracks = Array(columns).fill(1);
  units.forEach((unit, i) => {
    tracks[i % columns] = Math.max(tracks[i % columns], unit.length);
  });
  let count = 0;
  const starts = tracks.map((span) => {
    const start = count + 1;
    count += span;
    return start;
  });
  layer.style.setProperty("--compact-columns", String(count));
  units.forEach((unit, i) => {
    const col = i % columns;
    unit.forEach((wrapper, j) => {
      wrapper.style.gridRow = String(Math.floor(i / columns) + 1);
      wrapper.style.gridColumn = `${starts[col] + j} / span ${j === unit.length - 1 ? tracks[col] - j : 1}`;
    });
  });
}
function setSideArrow(control, left, visible, icons) {
  control.classList.toggle("hidden", visible === void 0);
  control.setAttribute("aria-expanded", String(!!visible));
  control.classList.toggle(icons.expandToRight, left === visible);
  control.classList.toggle(icons.collapseToLeft, left !== visible);
}
var init_DOMFamily = __esm({
  "src/renderers/DOMFamily.ts"() {
    "use strict";
    init_LayoutRules();
    init_Elements();
    init_TreeData();
  }
});

// src/services/Dependencies.ts
function installLoaders(dependencies) {
  loaders = dependencies;
}
function loadCanvas() {
  if (canvasEngine) return Promise.resolve();
  if (!loaders) throw new Error("Canvas loader requires the light module entry");
  return pending ?? (pending = loaders.canvas().then((engine) => {
    canvasEngine = engine;
  }).finally(() => {
    pending = void 0;
  }));
}
function pdfConstructor() {
  const win = getWindow();
  return win.jsPDF ?? win.jspdf?.jsPDF ?? pdf;
}
async function ensurePDF() {
  if (!pdfConstructor() && loaders) pdf = await loaders.pdf();
}
function htmlRenderer() {
  const provided = getWindow().html2canvas ?? (typeof html2canvas === "function" ? html2canvas : void 0);
  if (provided || !loaders) return provided;
  const source = loaders;
  return async (element, options) => {
    const render = html ?? (html = await source.html());
    return render(element, options);
  };
}
var loaders, pending, pdf, html, canvasEngine;
var init_Dependencies = __esm({
  "src/services/Dependencies.ts"() {
    "use strict";
    init_Elements();
  }
});

// src/renderers/CanvasMount.ts
function canvasLibrary() {
  if (__orgchartLeafer) return __orgchartLeafer;
  if (canvasEngine) return canvasEngine;
  const browser = getWindow();
  if (browser.LeaferUI && browser.LeaferIN?.viewport) return browser.LeaferUI;
  if (false) {
    const ui = null;
    return ui;
  }
  throw new Error("Canvas rendering requires leafer-ui and @leafer-in/viewport. With orgchart/light, await loadCanvas() first.");
}
function canvasTemplate(options, root) {
  const template = options.nodeTemplate;
  if (!template) return;
  const parser = getDocument().createElement("template");
  const cache = /* @__PURE__ */ new Map();
  function parse(html2) {
    const face = {};
    parser.innerHTML = html2;
    for (const part of Array.from(parser.content.childNodes)) {
      if (part.nodeType === 3 && !part.textContent?.trim()) continue;
      if (!isHtmlElement(part) || part.attributes.length !== 1) return;
      const key = part.className.trim();
      if (key !== "title" && key !== "content" && key !== "office") return;
      if (part.localName !== (key === "office" ? "span" : "div") || face[key] !== void 0) return;
      const image = part.firstElementChild;
      if (image) {
        const src = image.getAttribute("src")?.trim();
        if (key !== "title" || part.childElementCount !== 1 || !image.matches('img[class="avatar"]') || !src || image.getAttributeNames().some((name) => !["class", "src", "alt", "crossorigin"].includes(name)) || !["", "anonymous"].includes(image.getAttribute("crossorigin")?.toLowerCase() ?? "")) return;
        face.avatar = src;
      }
      face[key] = (part.textContent ?? "").trim().replace(/\s+/g, " ");
    }
    return face.title === void 0 ? void 0 : face;
  }
  const read = (node, level, parent) => {
    const parentId = parent?.[options.nodeId];
    const cached = cache.get(node);
    if (cached && cached.level === level && cached.parentId === parentId) return cached.face;
    const { html: html2 } = describeTemplate({ ...node, level, parentId }, template);
    const native = options.createNode || options.canvasTemplateMode === "html" ? void 0 : parse(html2);
    if (!native && options.canvasTemplateMode === "native") {
      throw new TypeError(`Unsupported native Canvas nodeTemplate at ${node[options.nodeId] ?? node[options.nodeTitle]}`);
    }
    const face = native ?? { html: html2 };
    if (cache.size >= 1024) cache.delete(cache.keys().next().value);
    cache.set(node, { level, parentId, face });
    return face;
  };
  read(root, 1);
  return Object.assign(read, { invalidate: (node) => cache.delete(node) });
}
function mountCanvasTree(chart, view, model, options, ui, initial, template) {
  const { locate, related, collapsed, isClosed, family } = model;
  const graph = chart.graph;
  let layoutGraph = graph && graphLayout(graph, options.edgeTypes);
  let root = graph ? graph.order[0]?.data ?? {} : model.root();
  const style = getWindow().getComputedStyle(view);
  const css = (name, fallback) => style.getPropertyValue("--oc-" + name).trim() || fallback;
  const direction = options.direction;
  const projection = new CanvasProjection(direction, () => layout);
  const { horizontal, axes, extent, project, unproject } = projection;
  let faceWidth = parseFloat(css("node-width", "130"));
  const lineHeight = parseFloat(css("row-height", "20"));
  let faceHeight = !template && !options.createNode && options.nodeContent === void 0 ? lineHeight : lineHeight * 2;
  let width = horizontal ? Math.max(faceHeight, 2 * lineHeight) : faceWidth;
  let height = horizontal ? faceWidth : faceHeight;
  const gutter = parseFloat(css("node-padding", "3")) + parseFloat(css("border-width", "2"));
  const grid = parseFloat(css("grid-step", "20"));
  const indent = gutter;
  let row = height + 2 * gutter, column = width + (horizontal ? 2 : 4) * gutter, levelGap = row + grid;
  let compactAt = compactRule(options);
  function layoutOnPath(path) {
    let compact = false, vertical = false;
    return path.map((node, i) => {
      vertical = vertical || !!(node.vertical || node.hybrid || options.verticalLevel && i + 2 >= options.verticalLevel);
      compact = !vertical && compactAt(node, i + 1, compact, path[i - 1]);
      return { compact, closed: isClosed(node, i + 1, compact) };
    });
  }
  const groupsView = model.groupsView;
  const visibility = groupsView?.visibility ?? initial?.visibility ?? treeVisibility();
  const { hiddenPeers, filtered, filterPeers, path: isolated } = visibility;
  const scene = new LayoutScene(
    graph ? "graph" : family ? "family" : "tree",
    { width, height, row, column, indent, gutter, grid, levelGap }
  );
  const { members, leafGroups, center, legendItems } = scene;
  const legendFont = `12px ${style.fontFamily}`;
  function measureLegend() {
    legendItems.length = 0;
    if (!layoutGraph?.legend.size) return;
    const metrics = view.ownerDocument.createElement("canvas").getContext("2d");
    if (!metrics) throw new Error("Cannot measure Canvas graph legend");
    metrics.font = legendFont;
    for (const entry of layoutGraph.legend.values()) {
      legendItems.push({ ...entry, width: 30 + Math.ceil(metrics.measureText(entry.label).width), x: 0, y: 0 });
    }
  }
  measureLegend();
  function visibleLayout(previous, positionedSpan) {
    const result = computeLayout(scene, {
      include: chart.interaction.included && ((node) => !!chart.interaction.included?.has(String(node[options.nodeId]))),
      root,
      graph,
      layoutGraph,
      family,
      groupsView,
      options,
      visibility,
      compactAt,
      isClosed,
      childrenOfNode,
      isFamilySource,
      compactColumns,
      familyColumns,
      positionedSpan
    }, previous);
    if (graph) {
      chart.interaction.placementBlocked = scene.blocked;
      view.classList.toggle("graph-placement-blocked", scene.blocked);
    }
    return result;
  }
  const background = options.workerLayout && !initial && !chart.interaction.included && !filtered.size && !isolated.length && !options.canvasAutoSize;
  let layout = background ? {
    node: root,
    width: column,
    height,
    x: 0,
    y: 0,
    level: 1,
    children: [],
    vertical: false,
    compact: false,
    closed: true
  } : visibleLayout();
  const renderer = new CanvasRenderer(view, ui, projection, options, wheelScale, () => {
    layer.forceUpdate();
    if (options.minimap) chart.scheduleMinimapUpdate(true);
  });
  const { engine, camera } = renderer;
  const scheduler = new WorkerScheduler(getWindow(), renderer.signal);
  let flushLayout;
  const viewport = engine.zoomLayer;
  let hovered;
  const state = chart.interaction;
  const multi = state.graphNodes;
  function selectedIds() {
    flushLayout?.();
    const items = multi.size ? [...multi] : state.selected ? [state.selected] : [];
    return items.filter((node) => members.has(node)).map((node) => String(node[options.nodeId]));
  }
  function hitPath(hit) {
    const path = [hit.node];
    for (let box = hit.parent; box; box = box.parent) path.push(box.node);
    return path.reverse();
  }
  function sideVisible(hit, left) {
    if (groupsView) return groupsView.sideVisible(hit.node, left);
    if (!hit.parent) return;
    const peers = childrenOfNode(hit.parent.node);
    const neighbor = peers[peers.indexOf(hit.node) + (left ? -1 : 1)];
    return neighbor && !hiddenPeers.has(neighbor) && hit.node !== layout.node;
  }
  const controls = getDocument().createElement("div");
  controls.className = "node controls-active";
  controls.tabIndex = -1;
  Object.assign(controls.style, {
    position: "absolute",
    display: "none",
    transformOrigin: "0 0",
    width: `${width + 2 * gutter}px`,
    height: `${row}px`,
    boxSizing: "border-box",
    transition: "none",
    pointerEvents: "none"
  });
  view.appendChild(controls);
  function nodeState(relation) {
    const parent = hovered?.parent;
    if (!hovered) return { exist: false, visible: false };
    if (graph && relation === "children") {
      const v = graph.byId.get(String(hovered.node[options.nodeId]));
      return { exist: !!v.children.size, visible: !!v.children.size && !v.collapsed };
    }
    if (groupsView && relation === "parent") return { exist: !!parent, visible: !!parent && members.has(parent.node) };
    if (groupsView && relation === "siblings") {
      const peers = groupsView.peers(hovered.node);
      return { exist: !!peers.length, visible: !!peers.length && peers.every((group) => members.has(group[0])) };
    }
    if (relation === "parent") return { exist: !!parent, visible: !!parent && hovered.node !== layout.node };
    if (relation === "siblings") {
      const exist = (parent?.node.children?.length ?? 0) > 1;
      return { exist, visible: exist && !!parent && !filtered.has(parent.node) && hovered.node !== layout.node };
    }
    if (relation === "children") {
      const exist = !!hovered.node.children?.length;
      return { exist, visible: exist && !hovered.closed };
    }
    return { exist: true, visible: true };
  }
  function positionOverlay(element, hit, inset) {
    const scale = viewport.scaleX;
    const point = camera.local(project(hit.x - width / 2 - inset, hit.y - inset));
    element.style.left = `${point.x}px`;
    element.style.top = `${point.y}px`;
    element.style.transform = `scale(${scale}) matrix(${axes.join(",")},0,0)`;
  }
  function hover(hit) {
    if (hit?.node === hovered?.node && hit?.closed === hovered?.closed) return;
    hovered = hit;
    controls.style.display = hit ? "block" : "none";
    if (hit) {
      positionOverlay(controls, hit, gutter);
      controls.classList.toggle("compact", !!hit.compact);
      controls.classList.toggle("looseMode", !!hit.compact && !hit.closed);
      setState(controls, "sourceData", {
        level: hit.level,
        hybrid: hit.node.hybrid,
        vertical: hit.parent?.vertical,
        compact: hit.compact,
        associatedCompact: hit.parent?.compact && !hit.compact
      });
      chart.nodeEnterLeaveHandler({ node: controls, type: "mouseenter" });
      for (const control of controls.children) {
        if (isHtmlElement(control)) control.style.pointerEvents = "auto";
        if (options.toggleSiblingsResp && control.classList.contains("horizontalEdge")) {
          const left = control.classList.contains("leftEdge");
          setSideArrow(control, left, sideVisible(hit, left), options.icons);
        }
      }
    }
    layer.forceUpdate();
  }
  const findCenter = (node, path) => canvasCenter(scene, node, layout, 0, 0, path);
  function capture() {
    flushLayout?.();
    const container = chart.chartContainer.getBoundingClientRect();
    const point = state.selected && findCenter(state.selected);
    const anchor = project(point?.x ?? members.get(layout.node)?.x ?? center(layout), point?.y ?? height / 2);
    return { visibility, selected: state.selected, anchorSelection: !!point, ...camera.capture(container, anchor) };
  }
  function syncTextLayer() {
    if (!chart.textLayer) return;
    const size = extent();
    Object.assign(chart.textLayer.style, {
      transformOrigin: "0 0",
      zIndex: "1",
      width: `${Math.max(size.width, view.clientWidth)}px`,
      height: `${Math.max(size.height, view.clientHeight)}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scaleX})`
    });
  }
  const avatars = new CanvasAvatarCache(view, () => layer.forceUpdate());
  function growCards(w, h) {
    const nextWidth = Math.max(faceWidth, w - 2 * gutter), nextHeight = Math.max(faceHeight, h - 2 * gutter);
    if (nextWidth === faceWidth && nextHeight === faceHeight) return;
    const middle = hitAt(camera.logical(view.clientWidth / 2, view.clientHeight / 2));
    const anchorNode = state.selected && cards.isVisible(state.selected) ? state.selected : middle?.node ?? state.selected;
    const point = anchorNode && findCenter(anchorNode);
    const previous = point ? project(point.x, point.y) : project(center(layout), height / 2);
    faceWidth = nextWidth;
    faceHeight = nextHeight;
    width = horizontal ? Math.max(faceHeight, 2 * lineHeight) : faceWidth;
    height = horizontal ? faceWidth : faceHeight;
    row = height + 2 * gutter;
    column = width + (horizontal ? 2 : 4) * gutter;
    levelGap = row + grid;
    scene.metrics = { width, height, row, column, indent, gutter, grid, levelGap };
    controls.style.width = `${width + 2 * gutter}px`;
    controls.style.height = `${row}px`;
    layout = visibleLayout();
    const next = point && anchorNode && findCenter(anchorNode);
    redraw(previous, next?.x ?? center(layout), next?.y ?? height / 2);
  }
  const cards = new CanvasCards(view, controls, chart.nodeIndex, (name, node, card) => {
    card.dispatchEvent(nodeEvent(chart, name, node, { node: card, data: snapshotOf(node) }));
  }, options.canvasAutoSize ? growCards : void 0);
  function makeCard(node, level, parent, html2) {
    const data = { ...node, level, parentId: parent?.[options.nodeId] };
    const card = chart.createNode(data, html2);
    card.removeAttribute("draggable");
    card.classList.remove("slide-up");
    card.classList.add("oc-canvas-card");
    Object.assign(card.style, {
      position: "absolute",
      margin: "0",
      transformOrigin: "0 0",
      width: options.canvasAutoSize ? card.style.width || "max-content" : `${faceWidth + 2 * gutter}px`,
      height: options.canvasAutoSize ? card.style.height || "auto" : `${faceHeight + 2 * gutter}px`,
      transition: "none"
    });
    return card;
  }
  function mountCard(node, level, parent, html2, x, y) {
    const current = cards.get(node);
    if (current) {
      const data = getState(current, "sourceData");
      if (data.level !== level || data.parentId !== parent?.node[options.nodeId]) cards.remove(node);
    }
    const point = camera.local(project(x, y + height / 2));
    cards.place(node, (signal) => {
      const card = makeCard(node, level, parent?.node, html2);
      card.addEventListener("click", (event) => {
        if (!event.defaultPrevented && isElementNode(event.target) && !event.target.closest(editingControl) && !event.ctrlKey && !event.metaKey) changeSelection(chart, node);
      }, { signal });
      return card;
    }, point.x, point.y, viewport.scaleX, state.selected === node, multi.has(node));
  }
  const layer = renderer.attachLayer(extent(), (ctx, bounds) => {
    syncTextLayer();
    avatars.beginFrame();
    cards.begin();
    paint(ctx, viewport.scaleX, true, false, void 0, void 0, template || options.createNode ? void 0 : bounds);
    cards.end();
    avatars.trim();
    if (options.minimap) chart.scheduleMinimapUpdate();
  });
  function paint(ctx, scale, interactive, overview = false, jobs, stage, clip) {
    if (!options.visibleLevel || chart.interaction.included?.size === 0) return;
    renderer.paint(ctx, scene, layout, {
      scale,
      interactive,
      overview,
      clip,
      jobs,
      faceWidth,
      faceHeight,
      lineHeight,
      fontFamily: style.fontFamily,
      legendFont,
      upright: direction === "t2b",
      avatars,
      css,
      connector: options.connectorStyle
    }, (paintCard, labels, node, x, y, level, parentBox) => {
      const id = node[options.nodeId];
      const key = String(id);
      if (chart.interaction.included && !chart.interaction.included.has(key)) return;
      const parent = graph ? !!graph.byId.get(key)?.children.size : !!node.children?.length;
      const active = interactive && hovered?.node === node;
      const face = labels ? template?.(node, level, parentBox?.node) : void 0;
      const brief = interactive && options.enhancedInteractions && scale < 0.75;
      if (labels && (options.createNode || face?.html !== void 0)) {
        if (interactive) {
          mountCard(node, level, parentBox, face?.html, x, y);
          const element = cards.get(node);
          if (element) markCard(chart, element, key);
        } else if (stage) {
          const point = project(x, y + height / 2);
          const card = cards.get(node)?.cloneNode(true) ?? makeCard(node, level, parentBox?.node, face?.html);
          if (!isHtmlElement(card)) throw new Error("Cannot export HTML card");
          Object.assign(card.style, { left: `${point.x}px`, top: `${point.y}px`, transform: "translate(-50%, -50%)" });
          stage.appendChild(card);
        }
        return;
      }
      const description = labels || !overview && options.nodeStyle ? describeCard(node, options, face, !overview && !brief) : void 0;
      const colors = description?.colors;
      const nativeFace = labels ? brief ? { title: description?.title } : face ?? description : void 0;
      const accent = chart.interaction.picked?.has(key) ? colors?.selectedColor ?? "#2563eb" : chart.interaction.matches?.has(key) ? colors?.matchColor ?? "#d97706" : void 0;
      paintCard(
        x,
        y,
        node === root,
        parent,
        state.selected === node || multi.has(node),
        active,
        accent ? { ...colors, backgroundColor: accent, color: "#fff", contentColor: "#fff" } : colors,
        nativeFace
      );
    });
    if (interactive && hovered) positionOverlay(controls, hovered, gutter);
  }
  function renderOverview(content, scale) {
    const size = extent();
    const canvas2 = view.ownerDocument.createElement("canvas");
    canvas2.width = Math.ceil(size.width * scale);
    canvas2.height = Math.ceil(size.height * scale);
    const ctx = canvas2.getContext("2d");
    if (!ctx) throw new Error("Cannot create Canvas minimap context");
    ctx.scale(scale, scale);
    paint(ctx, scale, false, true);
    content.replaceChildren(canvas2);
  }
  function moveFromMinimap(left, top, minimapScale) {
    hover();
    camera.moveFromMinimap(left, top, minimapScale);
    chart.scheduleMinimapUpdate();
  }
  function setScale(multiplier, anchor) {
    const scale = clampValue(viewport.scaleX * multiplier, options.zoomoutLimit, options.zoominLimit);
    hover();
    camera.zoom(scale, anchor);
    if (options.minimap) chart.scheduleMinimapUpdate();
  }
  function configure(next) {
    options = next;
    compactAt = compactRule(options);
    renderer.configure(next);
    setScale(1);
  }
  function exportSize() {
    flushLayout?.();
    const size = extent();
    for (const note of chart.getTextBoxes()) {
      size.width = Math.max(size.width, note.x + note.width);
      size.height = Math.max(size.height, note.y + note.height);
    }
    return { width: size.width + grid * 6, height: size.height + grid * 6 };
  }
  function vector() {
    const output = vectorChart(view.ownerDocument, exportSize(), options.connectorStyle);
    const offset = (x, y) => {
      const point = project(x, y);
      return { x: point.x + grid * 3, y: point.y + grid * 3 };
    };
    if (options.visibleLevel && chart.interaction.included?.size !== 0) drawCanvasScene(output.pen(offset), scene, layout, {
      left: 0,
      top: 0,
      right: layout.width,
      bottom: layout.height,
      scale: 1,
      labels: true,
      legendFont,
      connector: options.connectorStyle,
      line: css("line-color", "#3a695e"),
      text: "#18364f"
    }, (node, x, y, level, parent) => {
      const p = offset(x, y + height / 2);
      const face = template?.(node, level, parent?.node);
      output.card({ x: p.x - width / 2, y: p.y - height / 2, width, height }, describeCard(node, options, face));
    });
    for (const note of chart.getTextBoxes()) output.card({ ...note, x: note.x + grid * 3, y: note.y + grid * 3 }, { title: note.text });
    return output.serialize();
  }
  function snapshot(_token, region) {
    flushLayout?.();
    return exportCanvas({
      region,
      view,
      size: extent(),
      notes: chart.getTextBoxes(),
      padding: 3 * grid,
      exportScale: options.exportScale,
      background: css("paper-color", "#fff"),
      avatars,
      signal: renderer.signal,
      render: htmlRenderer(),
      paint: (ctx, scale, jobs, stage) => paint(ctx, scale, false, false, jobs, stage)
    });
  }
  function reset(fit = false) {
    flushLayout?.();
    hover();
    camera.reset(fit, center(layout), grid * 3 + gutter, options);
  }
  if (initial && chart.chartContainer) {
    const container = chart.chartContainer.getBoundingClientRect();
    const point = initial.anchorSelection && state.selected ? findCenter(state.selected) : void 0;
    const anchor = project(point?.x ?? members.get(layout.node)?.x ?? center(layout), point?.y ?? height / 2);
    camera.restore(container, anchor, initial);
  } else reset();
  function hitAt(point) {
    flushLayout?.();
    if (!options.visibleLevel || chart.interaction.included?.size === 0) return;
    return canvasHit(scene, layout, point, viewport.scaleX >= 0.5);
  }
  function pointerPoint(event) {
    return camera.pointer(event);
  }
  function menuTarget(event) {
    const point = pointerPoint(event);
    const hit = hitAt(point);
    if (hit) return { type: "node", node: null, data: snapshotOf(hit.node) };
    const nearest = canvasEdgeAt(scene, point, 5 / viewport.scaleX);
    return nearest ? { type: "edge", edge: { ...nearest } } : { type: "canvas" };
  }
  function destination(source, event) {
    const point = pointerPoint(event);
    const target = hitAt(point);
    if (!target || hitPath(target).includes(source.node)) return;
    const vertical = !!target.parent?.vertical;
    const fraction = vertical ? (point.y - target.y + gutter) / row : (point.x - target.x) / (width + 2 * gutter) + 0.5;
    const intent = resolveDrop(
      options.sortableSiblings ? fraction : 0.5,
      options.draggable,
      source.parent?.node === target.parent?.node,
      vertical
    );
    if (!intent) return;
    const temporary = /* @__PURE__ */ new Map();
    function element(node) {
      const existing = cards.get(node) ?? temporary.get(node);
      if (existing) return existing;
      const box = members.get(node) ?? (node === source.node ? source : node === target.node ? target : source.parent);
      const level = box?.level ?? 1;
      const parent = box?.parent?.node;
      const card = makeCard(node, level, parent, template?.(node, level, parent)?.html);
      card.style.left = "-100000px";
      view.appendChild(card);
      temporary.set(node, card);
      return card;
    }
    try {
      if (family) {
        const commit = model.familyDrop(source.node, target.node, intent.position, element);
        if (commit) return { target, commit, ...intent };
      } else if (allowsDrop(options, source.node, source.parent?.node, target.node) && (!options.dropCriteria || options.dropCriteria(
        element(source.node),
        source.parent ? element(source.parent.node) : null,
        element(target.node)
      ))) {
        return { target, commit: void 0, ...intent };
      }
    } finally {
      for (const card of temporary.values()) card.remove();
    }
    return;
  }
  bindCanvasInteraction({
    view,
    controls,
    signal: renderer.signal,
    graph,
    scene,
    get options() {
      return options;
    },
    multi,
    editingControl,
    markerColor: css("line-color", "#287654"),
    get familyCount() {
      return family?.length ?? 0;
    },
    layout: () => layout,
    textLayer: () => chart.textLayer,
    selected: () => state.selected,
    select: (node) => changeSelection(chart, node),
    selectIds: (ids) => changeGraphSelection(chart, ids),
    graphSelection: (root2) => graphSelection(chart, root2),
    markSelection: (item, selected) => markSelection(chart, item, selected),
    graphVertex,
    isElementNode,
    pointerPoint,
    hitAt,
    project,
    hover,
    redraw,
    positionOverlay,
    destination,
    commitMove: (origins, dx, dy) => moveGraph(chart, origins, dx, dy),
    notifyMove: (type, vertex, x, y, blocked) => graphMoveEvent(chart, view, type, vertex, x, y, blocked),
    drop(source, drop, startLayout) {
      const from = hitPath(source), to = hitPath(drop.target);
      const request = nodeDropEvent(chart, source.node, source.parent?.node, drop.target.node, {
        ...dropSnapshots(source.node, source.parent?.node ?? null, drop.target.node),
        ...drop.position ? { position: drop.position } : {}
      });
      request.delegateTarget = view;
      if (view.dispatchEvent(request) && chart.chart === view && layout === startLayout) {
        moveTree(chart, from, to, drop.position, drop.commit);
      }
    }
  });
  engine.on(ui.PointerEvent.TAP, (event) => {
    const hit = hitAt(unproject(event.getInnerPoint(layer)));
    hover(hit);
    changeSelection(chart, hit?.node);
  });
  function redraw(previous, anchorX = center(layout), anchorY = 0, updateOverview = true) {
    const anchor = project(anchorX, anchorY);
    camera.preserve(previous, anchor);
    hover();
    layer.set(extent());
    layer.forceUpdate();
    if (updateOverview && options.minimap) chart.scheduleMinimapUpdate(true);
  }
  function stateById(id, relation) {
    flushLayout?.();
    if (graph) {
      const v = graph.byId.get(String(id));
      if (!v) return { exist: false, visible: false };
      const vertices = relation === "self" ? [v] : graphRelations(v, relation);
      const shown2 = (peer) => members.has(peer.data);
      return { exist: !!vertices.length, visible: !!vertices.length && (relation === "siblings" ? vertices.every(shown2) : vertices.some(shown2)) };
    }
    const path = locate(id);
    const node = path[path.length - 1], parent = path[path.length - 2];
    if (family) {
      const records = relation === "self" ? [node] : relation === "siblings" ? groupsView.peers(node).flat() : related(id, relation);
      const visible2 = relation === "children" ? records.some((record2) => members.has(record2)) : records.every((record2) => members.has(record2));
      return { exist: !!records.length, visible: !!options.visibleLevel && !!records.length && visible2 };
    }
    const start = path.indexOf(layout.node);
    const states = layoutOnPath(path);
    function shown(end) {
      if (!options.visibleLevel || start < 0 || end < start) return false;
      for (let i = start; i < end; i++) {
        if (states[i].closed || hiddenPeers.has(path[i + 1])) return false;
      }
      return true;
    }
    if (relation === "parent") return { exist: !!parent, visible: shown(path.length - 2) };
    if (relation === "siblings") {
      const peers = related(id, "siblings");
      return { exist: !!peers.length, visible: !!peers.length && shown(path.length - 2) && !states[path.length - 2].closed && peers.every((peer) => !hiddenPeers.has(peer)) };
    }
    const visible = shown(path.length - 1);
    if (relation === "children") {
      const exist = !!node.children?.length;
      return { exist, visible: exist && visible && !states[path.length - 1].closed };
    }
    return { exist: true, visible };
  }
  function isolate(path) {
    for (let i = 1; i < path.length; i++) filterPeers(path[i - 1], path[i], true);
    isolated.splice(0, isolated.length, ...path);
  }
  function revealParent() {
    isolated.pop();
    if (isolated.length === 1) isolated.length = 0;
  }
  function setRelatedHidden(id, relation, hidden, direction2) {
    flushLayout?.();
    if (graph) throw new Error("Graph mode supports toggling reports only");
    const path = locate(id);
    const node = path[path.length - 1], parent = path[path.length - 2];
    const previous = project(center(layout), 0);
    if (groupsView) {
      if (!members.has(node)) return;
      groupsView.change(node, relation, hidden, direction2);
    } else if (!parent) return;
    else if (relation === "parent") {
      if (hidden) {
        if (!stateById(id, "self").visible || layout.node === node) return;
        isolate(path);
      } else {
        if (layout.node !== node) return;
        revealParent();
      }
    } else {
      filterPeers(parent, node, hidden, direction2);
      if (!hidden && layout.node === node) revealParent();
    }
    layout = visibleLayout();
    redraw(previous);
  }
  function setClosed(node, hidden, compact) {
    collapsed.set(node, hidden);
    if (family && compact && hidden) {
      for (const child of node.children?.flat() ?? []) {
        if (child.children?.length && compactAt(child, Number(child.level), true, node)) setClosed(child, true, true);
      }
    } else if (compact && hidden && !leafGroups.has(node)) {
      for (const child of childrenOfNode(node)) {
        if (child.children?.length) setClosed(child, true, true);
      }
    }
  }
  function setChildrenHidden(id, hidden) {
    if (graph) {
      const v = graphVertex(graph, id);
      if (v.children.size && v.collapsed !== hidden) {
        v.collapsed = hidden;
        if (deferLayout("visibility")) return;
        const previous2 = project(center(layout), 0);
        layout = visibleLayout();
        redraw(previous2);
      }
      return;
    }
    const path = locate(id);
    const node = path[path.length - 1];
    if (!node.children?.length) return;
    const { closed, compact } = layoutOnPath(path)[path.length - 1];
    if (closed === hidden) return;
    setClosed(node, hidden, compact);
    if (deferLayout("visibility")) return;
    const previous = project(center(layout), 0);
    layout = visibleLayout();
    redraw(previous);
  }
  let reuseLayout = true;
  let pendingTree = false;
  function applyChanges({ source, changes }) {
    if (renderer.signal.aborted) return;
    const deferred = !!flushLayout;
    if (deferred) {
      scheduler.invalidate();
      flushLayout = void 0;
    }
    if (changes.some((change) => change.kind === "replace" || source !== "edit" && !change.fields)) {
      const previous2 = project(center(layout), 0);
      if (graph) {
        layoutGraph = graphLayout(graph, options.edgeTypes);
        measureLegend();
      }
      root = graph ? graph.order[0]?.data ?? {} : model.root();
      isolated.length = 0;
      filtered.clear();
      pendingTree = false;
      if (!graph && deferLayout("edit")) return;
      layout = visibleLayout(!graph && !family && !chart.interaction.included && !isolated.length && !filtered.size ? layout : void 0);
      redraw(previous2, center(layout), 0, false);
      return;
    }
    if (graph) {
      if (deferred || changes.some((change) => change.fields?.includes("graphPosition"))) {
        const previous2 = project(center(layout), 0);
        layout = visibleLayout();
        redraw(previous2, center(layout), 0, false);
      } else if (changes.some((change) => change.kind === "fields")) layer.forceUpdate();
      return;
    }
    if (!pendingTree && !deferred) return;
    pendingTree = false;
    if ((deferred || changes.some((change) => change.kind !== "fields")) && deferLayout("edit")) {
      reuseLayout = true;
      return;
    }
    const previous = project(center(layout), 0);
    const incremental = !deferred && reuseLayout && !isolated.length;
    layout = visibleLayout(incremental ? layout : void 0);
    reuseLayout = true;
    if (incremental && !hovered && !template && !options.createNode && viewport.scaleX >= 0.5 && changes.every((change) => change.kind === "fields")) {
      const dirtyIds = new Set(changes.map((change) => change.id));
      for (const id of dirtyIds) {
        const path = locate(id);
        const point = findCenter(path[path.length - 1], path);
        if (point) renderer.repaintCard(project(point.x, point.y), faceWidth, faceHeight);
      }
      return;
    }
    redraw(previous, center(layout), 0, false);
  }
  function refresh(copies, removed, newRoot = false) {
    if (removed) cards.remove(removed);
    for (const [node, copy] of copies) {
      cards.remove(node);
      visibility.transfer(node, copy);
    }
    root = model.root();
    if (newRoot || removed || chart.interaction.included || filtered.size || isolated.length || family || typeof options.compact === "function") reuseLayout = false;
    if (removed && !groupsView && isolated.includes(removed)) {
      const index = isolated.indexOf(removed);
      if (index > 0) {
        const parent = isolated[index - 1];
        childrenOfNode(parent).forEach((peer) => hiddenPeers.delete(peer));
        filtered.delete(parent);
      }
      isolated.length = index > 1 ? index : 0;
    }
    if (newRoot) isolated.length = 0;
    if (removed) {
      for (const parent of filtered) {
        if (findDataLocation(removed, parent) || !childrenOfNode(parent).some((peer) => hiddenPeers.has(peer))) filtered.delete(parent);
      }
    }
    pendingTree = true;
  }
  function toggle(control) {
    flushLayout?.();
    if (!hovered) return;
    const { node, closed, parent, x: hitX } = hovered;
    const previous = project(hitX, 0);
    const relation = control.classList.contains("topEdge") ? "parent" : control.classList.contains("horizontalEdge") ? "siblings" : "children";
    const direction2 = relation === "siblings" && options.toggleSiblingsResp ? control.classList.contains("leftEdge") ? "left" : "right" : void 0;
    const hiding = direction2 ? sideVisible(hovered, direction2 === "left") : nodeState(relation).visible;
    if (hiding === void 0) return;
    if (graph) graph.byId.get(String(node[options.nodeId])).collapsed = !closed;
    else if (relation === "children") setClosed(node, !closed, !!hovered.compact);
    if (relation !== "children" && groupsView) groupsView.change(node, relation, hiding, direction2);
    else {
      if (relation === "siblings" && parent) filterPeers(parent.node, node, hiding, direction2);
      if (relation === "parent" && parent && hiding) isolate(hitPath(hovered));
      else if (relation !== "children" && layout.node === node && !hiding) revealParent();
    }
    if (relation !== "children" || !deferLayout("visibility", node, hitX)) {
      layout = visibleLayout();
      const point = findCenter(node);
      redraw(previous, point?.x);
    }
    view.dispatchEvent(nodeEvent(chart, (hiding ? "hide-" : "show-") + relation + ".orgchart", node, { node, data: snapshotOf(node) }));
  }
  controls.addEventListener("click", (event) => {
    if (isElementNode(event.target) && event.target !== controls) toggle(event.target);
  }, { signal: renderer.signal });
  controls.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (isHtmlElement(event.target)) event.target.click();
    }
  }, { signal: renderer.signal });
  let ready = false, pending2 = !!background;
  function initialized() {
    if (!ready || pending2 || renderer.signal.aborted) return;
    options.initCompleted?.(view);
    view.dispatchEvent(createTriggeredEvent("init.orgchart"));
  }
  function deferLayout(reason, anchor, anchorX) {
    if (!options.workerLayout || pending2 || options.canvasAutoSize || isolated.length || filtered.size || chart.interaction.included?.size === 0) {
      if (flushLayout) {
        scheduler.invalidate();
        flushLayout = void 0;
      }
      return false;
    }
    const included = chart.interaction.included;
    const include = included && ((node) => included.has(String(node[options.nodeId])));
    const current = () => flushLayout === flush && !renderer.signal.aborted;
    const finish = (box, error, synchronous = false) => {
      if (!current()) return;
      flushLayout = void 0;
      const previous = project(anchorX ?? center(layout), 0);
      layout = box ?? visibleLayout();
      redraw(previous, anchor ? findCenter(anchor)?.x : center(layout));
      view.dispatchEvent(createTriggeredEvent("layout.orgchart", { worker: !!box, stale: false, reason, synchronous, error }));
    };
    const flush = () => {
      scheduler.invalidate();
      finish(void 0, void 0, true);
    };
    flushLayout = flush;
    if (layoutGraph) startGraphWorker(scheduler, layoutGraph.ranks, width, current, (span, error) => finish(span !== void 0 && current() ? visibleLayout(void 0, span) : void 0, error));
    else if (family) startFamilyWorker(scheduler, scene, family, compactAt, isClosed, options.verticalLevel, current, finish, include);
    else startTreeWorker(scheduler, scene.metrics, root, compactAt, isClosed, options.verticalLevel, finish, include);
    return true;
  }
  if (background) {
    const placeholder = layout;
    const current = () => layout === placeholder;
    const finish = (result, error) => {
      if (renderer.signal.aborted) return;
      const stale = !current();
      if (!stale) {
        const previous = project(center(layout), 0);
        layout = result ?? visibleLayout();
        redraw(previous);
      }
      pending2 = false;
      view.dispatchEvent(createTriggeredEvent("layout.orgchart", { worker: !!result && !stale, stale, error }));
      initialized();
    };
    if (layoutGraph) startGraphWorker(scheduler, layoutGraph.ranks, width, current, (span, error) => {
      finish(span !== void 0 && current() ? visibleLayout(void 0, span) : void 0, error);
    });
    else if (family) startFamilyWorker(scheduler, scene, family, compactAt, isClosed, options.verticalLevel, current, finish);
    else startTreeWorker(scheduler, scene.metrics, root, compactAt, isClosed, options.verticalLevel, finish);
  }
  renderer.ready(() => {
    ready = true;
    initialized();
  });
  const validatePatch = template && ((id, draft) => {
    if (graph) {
      const vertex = graphVertex(graph, id);
      template(draft, vertex.rank + 1);
      template.invalidate(vertex.data);
      return;
    }
    const path = locate(id);
    template(draft, path.length, path[path.length - 2]);
    if (family) template.invalidate(path[path.length - 1]);
  });
  function invalidateCard(node) {
    template?.invalidate(node);
    cards.remove(node);
  }
  const nodes = {
    getHierarchy(includeNodeData) {
      if (family) {
        const key = options.nodeId;
        let missing = false;
        const exportGroups = (rows) => rows.map((group) => group.map((member) => {
          const { children: children2, ...fields2 } = member;
          const id = member[key];
          if (id == null || id === "") missing = true;
          const result2 = { ...includeNodeData ? fields2 : {}, id: String(id) };
          if (children2?.length && isFamilySource(children2)) result2.children = exportGroups(children2);
          return result2;
        }));
        const result = exportGroups(family);
        return missing ? missingId : result;
      }
      return canvasData(root, options.nodeId, includeNodeData) ?? missingId;
    },
    getNodeState(nodeEl, relation) {
      if (typeof nodeEl !== "object") return stateById(canvasId(nodeEl), relation ?? "self");
      if (nodeEl === controls) return nodeState(relation ?? "self");
      const data = nodeEl && getState(nodeEl, "sourceData");
      if (data && view.contains(nodeEl) && nodeEl.classList.contains("oc-canvas-card")) {
        return stateById(canvasId(data[options.nodeId]), relation ?? "self");
      }
      return { exist: false, visible: false };
    },
    hideParent(nodeEl) {
      return setRelatedHidden(canvasId(nodeEl), "parent", true);
    },
    showParent(nodeEl) {
      return setRelatedHidden(canvasId(nodeEl), "parent", false);
    },
    hideChildren(nodeEl) {
      return setChildrenHidden(canvasId(nodeEl), true);
    },
    showChildren(nodeEl) {
      return setChildrenHidden(canvasId(nodeEl), false);
    },
    hideSiblings(nodeEl, direction2) {
      return setRelatedHidden(canvasId(nodeEl), "siblings", true, direction2);
    },
    showSiblings(nodeEl, direction2) {
      return setRelatedHidden(canvasId(nodeEl), "siblings", false, direction2);
    },
    flatRows: family || graph ? void 0 : () => {
      const rows = [];
      return canvasData(root, options.nodeId, true, rows) ? rows : missingId;
    }
  };
  return {
    applyChanges,
    reset,
    capture,
    setScale,
    configure,
    refresh,
    exportSize,
    vector,
    stageMutation(change) {
      if (change.kind === "transfer") return refresh(change.copies, change.removed, change.newRoot);
      if (change.kind === "invalidate") return invalidateCard(change.node);
      if (change.kind === "fields") {
        validatePatch?.(change.id, change.draft);
        return (data) => {
          if (family || graph) invalidateCard(data);
          if (family) refresh(/* @__PURE__ */ new Map());
        };
      }
      if (family) refresh(/* @__PURE__ */ new Map(), change.kind === "structure" && change.action === "remove" ? change.target : void 0);
      return;
    },
    refreshMarks(reflow) {
      if (reflow) {
        if (deferLayout("filter")) return;
        const previous = project(center(layout), 0);
        layout = visibleLayout();
        redraw(previous);
      } else layer.forceUpdate();
    },
    nodes,
    browser: {
      snapshot,
      menuTarget,
      captureMenu: true,
      renderOverview,
      requireElements(operation) {
        throw new Error(operation === "tree" ? "This operation requires DOM nodes. Edit the tree and call init({ data }) instead." : "Canvas has no per-node elements. Use getHierarchy() or getFlatDatasource() instead.");
      },
      observeOverview: () => void 0,
      bindClipboardPointer() {
      },
      syncAccessibility() {
      },
      hitId(event) {
        const value = hitAt(pointerPoint(event))?.node[options.nodeId];
        return typeof value === "number" || typeof value === "string" ? value : void 0;
      },
      inside(rect) {
        flushLayout?.();
        const bounds = view.getBoundingClientRect();
        if (viewport.scaleX < 0.5 || !options.visibleLevel || chart.interaction.included?.size === 0) return [];
        return canvasMarquee(
          scene,
          layout,
          camera.logical(Math.max(rect.left - bounds.left, 0), Math.max(rect.top - bounds.top, 0)),
          camera.logical(Math.min(rect.right - bounds.left, bounds.width), Math.min(rect.bottom - bounds.top, bounds.height)),
          options.nodeId
        );
      }
    },
    panBy(dx, dy) {
      viewport.set({ x: viewport.x + dx, y: viewport.y + dy, scale: viewport.scaleX });
    },
    centerNode(node, path, duration = 0) {
      flushLayout?.();
      if (!options.visibleLevel || !view.clientWidth || !view.clientHeight) return false;
      const point = findCenter(node, path);
      if (!point) return false;
      hover();
      const local = camera.local(project(point.x, point.y));
      const { x, y, scaleX } = viewport;
      const dx = view.clientWidth / 2 - local.x, dy = view.clientHeight / 2 - local.y;
      chart.interaction.stopAnimation = animateChart(view, duration, (t) => viewport.set({ x: x + t * dx, y: y + t * dy, scale: scaleX }));
      return true;
    },
    syncTextLayer,
    invalidateCard,
    graphRect(vertex) {
      flushLayout?.();
      const box = members.get(vertex.data);
      return box && [box.x - width / 2, box.y, box.x + width / 2, box.y + height];
    },
    clipboardIds(explicit) {
      if (explicit) throw new TypeError("Canvas clipboard operations use the current card selection");
      return selectedIds();
    },
    projectGraphSelection: () => layer.forceUpdate(),
    overviewScale: (scale) => scale,
    minimapViewport: camera.minimapViewport,
    minimapBounds: camera.minimapBounds,
    moveFromMinimap,
    projectSelection() {
      layer.forceUpdate();
    },
    destroy: () => renderer.destroy(cards, avatars)
  };
}
function canvasId(target) {
  if (typeof target === "string" && target.length || typeof target === "number" && Number.isFinite(target)) return target;
  throw new TypeError("Canvas requires a nonempty string or finite numeric node ID");
}
var init_CanvasMount = __esm({
  "src/renderers/CanvasMount.ts"() {
    "use strict";
    init_Elements();
    init_NodeRef();
    init_Clipboard();
    init_SelectionProjection();
    init_DragDrop();
    init_Navigation();
    init_Viewport();
    init_DropPolicy();
    init_GraphData();
    init_Hierarchy();
    init_LayoutRules();
    init_GraphWorker();
    init_TreeData();
    init_CanvasConnections();
    init_CanvasExport();
    init_CanvasHitTest();
    init_CanvasInteraction();
    init_LayoutEngine();
    init_TreeWorker();
    init_WorkerScheduler();
    init_CanvasPaint();
    init_CanvasRenderer();
    init_CanvasView();
    init_Drawing();
    init_ChartNavigation();
    init_DOMFamily();
    init_GraphGeometry();
    init_Commands();
    init_Dependencies();
  }
});

// src/renderers/DOMRebuild.ts
function projectMove(chart, node, target, position) {
  const family = chart.tree?.family;
  if (family) {
    const selected = chart.interaction.selection();
    const layer = chart.chart.querySelector(":scope > .nodes");
    if (!layer) throw new Error("Missing family chart layer");
    prepareNodeData(family, true);
    layer.replaceChildren();
    chart.nodeIndex = /* @__PURE__ */ new WeakMap();
    chart.buildHierarchy(layer, family);
    if (selected) chart.nodeIndex.get(selected)?.classList.add("focused");
    applyFamilyVisibility(chart);
    return;
  }
  const card = chart.nodeIndex.get(node), zone = chart.nodeIndex.get(target);
  if (!card || !zone) throw new Error("Missing move endpoint");
  if (position) return moveSibling(chart, card, zone, position);
  const parent = chart.getParent(card);
  if (chart.options.compact || chart.options.verticalLevel || chart.chart.querySelector(".node.compact, .nodes.vertical") || hasHybridNodes(chart.datasource)) {
    return rebuildFromData(chart, target, null, getCommonAncestorData(chart, parent, zone) || chart.datasource);
  }
  const hierarchy = card.closest(".hierarchy");
  if (!hierarchy) throw new Error("Missing hierarchy for moved node");
  let destination = zone.parentElement?.querySelector(":scope > .nodes");
  if (!destination) {
    destination = getDocument().createElement("ul");
    destination.className = "nodes";
    zone.after(destination);
  }
  const previous = hierarchy.parentElement;
  destination.appendChild(hierarchy);
  if (previous?.matches(".nodes") && !previous.querySelector(":scope > .hierarchy")) previous.remove();
  destination.classList.remove("hidden");
  zone.closest(".hierarchy")?.classList.remove("isChildrenCollapsed");
  chart.getChildren(zone).forEach((child) => {
    child.classList.remove("slide-up", "sliding");
    child.closest(".hierarchy")?.classList.remove("isCollapsedDescendant");
  });
  chart.refreshNodeControls(parent);
  chart.refreshNodeControls(zone);
  synchronizeNodeData(chart, card, chart.getUpperLevel(card), target);
}
function projectStructure(chart, card, action, inserted, position) {
  const node = getState(card, "sourceData");
  const parent = chart.getParent(card);
  const parentData = parent && getState(parent, "sourceData");
  if (position && Array.isArray(inserted)) return insertSiblings(chart, card, inserted, position);
  if (chart.tree?.family || chart.options.compact || chart.chart.querySelector(".node.compact")) {
    if (action === "children") return rebuildFromData(chart, node);
    if (action === "remove") return rebuildFromData(chart, null, null, parentData);
    if (inserted && !Array.isArray(inserted)) return rebuildFromData(chart, inserted, parent ? null : chart.datasource);
    return rebuildFromData(chart, parentData);
  }
  const hierarchy = card.closest(".hierarchy");
  if (action === "remove") {
    if (chart.getNodeState(card, "siblings").exist) hierarchy?.remove();
    else hierarchy?.parentElement?.remove();
    chart.refreshNodeControls(parent);
  } else if (action === "children" && Array.isArray(inserted)) {
    chart.buildChildNode(hierarchy, inserted);
    chart.refreshNodeControls(card);
  } else if (action === "parent" && inserted && !Array.isArray(inserted)) {
    chart.buildParentNode(card, inserted);
    getState(card, "nodeData").parentId = node.parentId;
    card.setAttribute("data-parent", node.parentId);
    chart.refreshNodeControls(chart.getParent(card));
  } else if (inserted) {
    if (!Array.isArray(inserted)) {
      chart.buildParentNode(card, inserted);
      const parentCard = chart.nodeIndex.get(inserted);
      const layer = hierarchy?.parentElement;
      if (!parentCard || !layer) throw new Error("Missing parent or child container");
      let before = true;
      for (const sibling of inserted.children?.flat() ?? []) {
        if (sibling === node) {
          before = false;
          continue;
        }
        const item = getDocument().createElement("li");
        item.className = "hierarchy";
        if (before) layer.insertBefore(item, hierarchy);
        else layer.appendChild(item);
        chart.buildHierarchy(item, sibling);
      }
      synchronizeNodeData(chart, card, chart.getUpperLevel(card), inserted);
      chart.refreshNodeControls(parentCard);
      return;
    }
    chart.buildSiblingNode(hierarchy, inserted);
    const container = card.closest(".nodes");
    if (container) setState(container, "siblingsLoaded", true);
    chart.refreshNodeControls(chart.getParent(card));
  }
}
function getCommonAncestorData(orgChart, firstNode, secondNode) {
  const ancestors = /* @__PURE__ */ new Set();
  let current = firstNode;
  while (current) {
    ancestors.add(current);
    current = orgChart.getParent(current);
  }
  current = secondNode;
  while (current) {
    if (ancestors.has(current)) {
      return getState(current, "sourceData");
    }
    current = orgChart.getParent(current);
  }
  return null;
}
function synchronizeNodeData(orgChart, node, level, parentData) {
  const data = getState(node, "sourceData");
  if (!data) {
    return;
  }
  data.level = level;
  if (parentData && parentData[orgChart.options.nodeId] !== void 0) {
    data.parentId = parentData[orgChart.options.nodeId];
    node.setAttribute("data-parent", data.parentId);
  } else {
    delete data.parentId;
    node.removeAttribute("data-parent");
  }
  const stored = Object.assign({}, data);
  delete stored.children;
  setState(node, "nodeData", stored);
  Object.assign(node, { __ocNodeData: stored });
  orgChart.getChildren(node).forEach(function(child) {
    synchronizeNodeData(orgChart, child, level + 1, data);
  });
}
function rebuildFromData(orgChart, expandedData, updatedDatasource, affectedData) {
  const chartElement = orgChart.chart;
  const datasource = updatedDatasource || getState(chartElement, "datasource") || orgChart.options.data;
  const expansionStates = /* @__PURE__ */ new Map();
  const transform = chartElement.style.transform;
  const transformOrigin = chartElement.style.transformOrigin;
  const scrollLeft = orgChart.chartContainer.scrollLeft;
  const scrollTop = orgChart.chartContainer.scrollTop;
  const activeElement = getDocument().activeElement;
  const focusedNode = activeElement && activeElement.closest ? activeElement.closest(".node") : null;
  const hadFocus = !!focusedNode && chartElement.contains(focusedNode);
  const focusedData = focusedNode ? getState(focusedNode, "sourceData") : null;
  const focusControl = activeElement ? ["topEdge", "bottomEdge", "leftEdge", "rightEdge", "toggleBtn", "backToCompactSymbol", "backToLooseSymbol"].find(function(className) {
    return activeElement.classList.contains(className);
  }) : null;
  const rebuildData = affectedData || expandedData;
  let rebuildNode = !updatedDatasource && rebuildData ? orgChart.nodeIndex.get(rebuildData) ?? null : null;
  while (rebuildNode?.parentElement?.classList.contains("node")) {
    rebuildNode = rebuildNode.parentElement;
  }
  const oldNodes = [];
  const pendingNodes = rebuildNode ? [rebuildNode] : findAll(chartElement, ".node");
  if (rebuildNode) {
    let node;
    while ((node = pendingNodes.pop()) !== void 0) {
      oldNodes.push(node);
      Array.prototype.push.apply(pendingNodes, orgChart.getChildren(node));
    }
  } else {
    Array.prototype.push.apply(oldNodes, pendingNodes);
  }
  oldNodes.forEach(function(nodeElement) {
    const hierarchy = nodeElement.closest(".hierarchy");
    expansionStates.set(getState(nodeElement, "sourceData"), {
      visible: orgChart.getNodeState(nodeElement).visible,
      controls: nodeElement.classList.contains("controls-active"),
      hidden: nodeElement.classList.contains("hidden"),
      hierarchyHidden: hierarchy && hierarchy.classList.contains("hidden"),
      hierarchyClasses: hierarchy ? ["isSiblingsCollapsed", "left-sibs", "right-sibs", "isAncestorsCollapsed"].filter(function(className) {
        return hierarchy.classList.contains(className);
      }) : [],
      expanded: nodeElement.classList.contains("compact") ? nodeElement.classList.contains("looseMode") : orgChart.getNodeState(nodeElement, "children").visible
    });
  });
  if (rebuildNode) {
    const data = getState(rebuildNode, "sourceData");
    const parent = orgChart.getParent(rebuildNode);
    const parentData = parent ? getState(parent, "sourceData") : null;
    const level = orgChart.getUpperLevel(rebuildNode);
    const layer = getChildNodesContainer(rebuildNode);
    const oldNodeSet = new Set(oldNodes);
    const transitions = getState(chartElement, "pendingTransitions");
    if (transitions) {
      transitions.forEach(function(cancel) {
        if (oldNodeSet.has(cancel.element)) {
          cancel();
        }
      });
    }
    oldNodes.slice(1).forEach(function(node) {
      orgChart.nodeIndex.delete(getState(node, "sourceData"));
    });
    if (layer) {
      layer.remove();
    }
    childrenOf(rebuildNode).filter(function(child) {
      return child.matches(".node, .nodes");
    }).forEach(function(child) {
      child.remove();
    });
    prepareNodeData(data, true);
    data.level = level;
    if (parentData && (parentData.hybrid || parentData.vertical)) {
      data.vertical = true;
    } else if (parentData && parentData.compact) {
      data.compact = !!(data.children && data.children.length);
      data.associatedCompact = !data.compact;
    }
    if (orgChart.options.compact === true && data.children && data.children.length || typeof orgChart.options.compact === "function" && orgChart.options.compact(data)) {
      data.compact = true;
    }
    const compact = !!(data.children && data.children.length) && usesCompactLayout(data, orgChart.options, level);
    rebuildNode.classList.toggle("compact", compact);
    rebuildNode.style.gridTemplateColumns = compact ? "repeat(" + compactColumns(data.children.length) + ", auto)" : "";
    rebuildNode.classList.remove("sliding");
    if (data.children && data.children.length) {
      data.children.flat().forEach(function(child) {
        child.parentId = data[orgChart.options.nodeId];
      });
      orgChart.buildInferiorNodes(rebuildNode.parentElement, rebuildNode, data, level);
    }
    synchronizeNodeData(orgChart, rebuildNode, level, parentData);
    orgChart.handleCompactNodes();
    orgChart.refreshNodeControls(rebuildNode);
  } else {
    prepareNodeData(datasource, true);
    const layer = chartElement.querySelector(":scope > .nodes");
    if (!layer) throw new Error("Missing tree layer");
    layer.replaceChildren();
    orgChart.nodeIndex = /* @__PURE__ */ new WeakMap();
    const root = Array.isArray(datasource) ? layer : layer.appendChild(getDocument().createElement("li"));
    if (root !== layer) root.className = "hierarchy";
    orgChart.buildHierarchy(root, datasource);
    orgChart.handleCompactNodes();
    orgChart.refreshNodeControls();
  }
  orgChart.chart.style.transform = transform;
  orgChart.chart.style.transformOrigin = transformOrigin;
  const restoredNodes = rebuildNode ? [rebuildNode] : findAll(orgChart.chart, ".node");
  if (rebuildNode) {
    const pending2 = orgChart.getChildren(rebuildNode);
    let node;
    while ((node = pending2.pop()) !== void 0) {
      restoredNodes.push(node);
      Array.prototype.push.apply(pending2, orgChart.getChildren(node));
    }
  }
  restoredNodes.forEach(function(nodeElement) {
    const nodeData = getState(nodeElement, "sourceData");
    const state = expansionStates.get(nodeData);
    const expanded = nodeData === expandedData || state && state.expanded;
    if (state) {
      if (orgChart.interaction.selected === nodeData) nodeElement.classList.add("focused");
      if (orgChart.interaction.graphNodes.has(nodeData)) nodeElement.classList.add("selected");
      nodeElement.classList.toggle("hidden", state.hidden);
      const hierarchy = nodeElement.closest(".hierarchy");
      if (hierarchy) {
        hierarchy.classList.toggle("hidden", !!state.hierarchyHidden);
        state.hierarchyClasses.forEach(function(className) {
          hierarchy.classList.add(className);
        });
      }
    }
    if (state && state.visible) {
      nodeElement.classList.remove("slide-up");
    }
    if (nodeElement.classList.contains("compact")) {
      if (expanded && orgChart.getChildren(nodeElement).length) {
        orgChart.backToLooseHandler({ compactNode: nodeElement });
      }
    } else {
      const childContainer = getChildNodesContainer(nodeElement);
      if (childContainer && (state || nodeData === expandedData)) {
        childContainer.classList.toggle("hidden", !expanded);
        nodeElement.closest(".hierarchy")?.classList.toggle("isChildrenCollapsed", !expanded);
        if (expanded) {
          orgChart.getChildren(nodeElement).forEach(function(child) {
            child.classList.remove("slide-up");
          });
        }
      }
    }
  });
  expansionStates.forEach(function(state, data) {
    const node = orgChart.nodeIndex.get(data);
    if (node && state.controls) {
      orgChart.nodeEnterLeaveHandler({ type: "mouseenter", node });
    }
  });
  const focusTarget = focusedData ? orgChart.nodeIndex.get(focusedData) : null;
  if (focusTarget && hadFocus) {
    const control = focusControl ? focusTarget.querySelector(":scope > ." + focusControl) : null;
    (control || focusTarget).focus({ preventScroll: true });
  }
  orgChart.chartContainer.scrollLeft = scrollLeft;
  orgChart.chartContainer.scrollTop = scrollTop;
}
var init_DOMRebuild = __esm({
  "src/renderers/DOMRebuild.ts"() {
    "use strict";
    init_DOMFamily();
    init_Elements();
    init_DragDrop();
    init_LayoutRules();
    init_TreeData();
    init_TreeAdapter();
  }
});

// src/renderers/DOMGraph.ts
function setGraphCollapsed(chart, node, collapsed) {
  const graph = chart.graph;
  const v = graph?.byId.get(node.id);
  if (!v || chart.nodeIndex.get(v.data) !== node || !graph) return;
  v.collapsed = collapsed;
  graph.refresh?.();
}
function streamGraphStrokes(graph, included, emit) {
  const drawing = strokes.get(graph);
  if (!drawing) throw new Error("Graph drawing is not mounted");
  for (const stroke of drawing) {
    if (stroke.path && (!included || included.has(stroke.from) && included.has(stroke.to))) emit(stroke);
  }
}
function projectStroke(entry, path) {
  entry.stroke.path = path;
  if (!path) entry.path.removeAttribute("d");
  else if (entry.path.getAttribute("d") !== path) entry.path.setAttribute("d", path);
}
function renderGraph(chart, el, graph) {
  const listeners = new (getWindow()).AbortController();
  const { signal } = listeners;
  const doc = el.ownerDocument, svgNS = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "graph-lines");
  svg.setAttribute("aria-hidden", "true");
  el.classList.add("graph-chart");
  const stage = el.appendChild(doc.createElement("div"));
  stage.className = "graph-stage";
  stage.appendChild(svg);
  const { ranks, slots, gaps, routes, legend } = graphLayout(graph, chart.options.edgeTypes);
  const cards = /* @__PURE__ */ new Map();
  const toggles = /* @__PURE__ */ new Map();
  for (const v of graph.order) {
    const card = chart.createNode(v.data);
    cards.set(v, stage.appendChild(card));
    card.classList.remove("slide-up");
    if (!v.children.size) continue;
    const toggle = card.appendChild(doc.createElement("button"));
    toggle.type = "button";
    toggle.className = "graph-toggle";
    toggle.textContent = v.collapsed ? "+" : "\u2212";
    toggle.addEventListener("click", () => setGraphCollapsed(chart, card, !v.collapsed));
    toggles.set(v, toggle);
  }
  const paths = [];
  for (const { from, to, edge, hops } of routes) {
    const path = svg.appendChild(doc.createElementNS(svgNS, "path"));
    const stroke = {
      kind: "graph-stroke",
      path: "",
      from: String(from.data[chart.options.nodeId]),
      to: String(to.data[chart.options.nodeId])
    };
    path.setAttribute("data-from", stroke.from);
    path.setAttribute("data-to", stroke.to);
    path.setAttribute("stroke-width", String(chart.options.connectorStyle?.width ?? defaultConnectorWidth));
    if (chart.options.contextMenu) path.style.pointerEvents = "visibleStroke";
    if (edge.kind !== void 0) {
      path.setAttribute("data-kind", edge.kind);
      const dash = legendStroke(!!legend.get(edge.kind)?.dashed);
      if (dash.length) stroke.dash = dash.join(" ");
    }
    if (stroke.dash) path.setAttribute("stroke-dasharray", stroke.dash);
    paths.push({ from, to, path, hops, stroke });
  }
  strokes.set(graph, paths.map((entry) => entry.stroke));
  if (legend.size) {
    const list = el.appendChild(doc.createElement("ul"));
    list.className = "graph-legend";
    for (const { label, dashed } of legend.values()) {
      const item = list.appendChild(doc.createElement("li"));
      const swatch = item.appendChild(doc.createElement("span"));
      swatch.setAttribute("aria-hidden", "true");
      swatch.style.borderTopStyle = legendStroke(dashed).length ? "dashed" : "solid";
      item.appendChild(doc.createTextNode(label));
    }
  }
  for (const row of ranks) for (const s of row) if (s.vertex) stage.appendChild(cards.get(s.vertex));
  let visible = /* @__PURE__ */ new Set();
  const highlight = (v) => {
    chart.interaction.focus = v?.data;
    for (const [peer, card] of cards) {
      card.classList.toggle("graph-muted", !!v && peer !== v && !v.parents.has(peer) && !v.children.has(peer));
      card.classList.toggle("graph-selected", peer === v);
    }
    for (const { from, to, path } of paths) {
      const related = v === from || v === to;
      path.setAttribute("opacity", !v || related ? "1" : "0.2");
    }
  };
  const vertexAt = (target) => {
    const card = isElementNode(target) ? target.closest(".node") : null;
    return card && stage.contains(card) ? graph.byId.get(card.id) : void 0;
  };
  graph.highlight = (vertex) => highlight(vertex && visible.has(vertex) ? vertex : void 0);
  el.addEventListener("focusin", (e) => highlight(vertexAt(e.target)), { signal });
  el.addEventListener("focusout", (e) => {
    if (!vertexAt(e.relatedTarget)) highlight();
  }, { signal });
  el.addEventListener("click", (e) => {
    const v = vertexAt(e.target);
    if (chart.graph === graph) changeSelection(chart, v?.data);
    highlight(v);
  }, { signal });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && chart.graph === graph) {
      changeSelection(chart);
      highlight();
    }
  }, { signal });
  const movable = chart.options.graphDraggable || chart.options.graphClipboard;
  const baseRects = /* @__PURE__ */ new Map();
  let baseWidth = 0, baseHeight = 0;
  const shownPaths = () => paths.filter((entry) => entry.hops[0].shown);
  let move, frame, suppressClick = false;
  const win = getWindow();
  const setSize = (width, height) => {
    stage.style.width = `${width}px`;
    stage.style.height = `${height}px`;
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
  };
  const applyPositions = (preview) => {
    const placement = placeGraph(baseRects, shownPaths(), movable === "horizontal", preview);
    if (!placement) return false;
    const { layout, routes: routes2 } = placement;
    let width = baseWidth, height = baseHeight;
    for (const [v, [l, t, r, b]] of layout) {
      const card = cards.get(v);
      if (card.offsetLeft !== l) card.style.left = `${l}px`;
      if (card.offsetTop !== t) card.style.top = `${t}px`;
      width = Math.max(width, r);
      height = Math.max(height, b);
    }
    const upright = verticalSegments([...routes2.values()]);
    for (const [entry, route] of routes2) {
      const crossed = graphRoutePath(route, upright);
      const d = route === entry.route && crossed === entry.crossedPath ? entry.basePath : crossed;
      projectStroke(entry, d);
      for (const [x, y] of route) {
        if (x >= width) width = x + 2;
        if (y >= height) height = y + 2;
      }
    }
    setSize(width, height);
    return true;
  };
  const draw = () => {
    for (const [v, card] of cards) {
      if (card.classList.contains("hidden")) continue;
      const s = slots.get(v);
      s.width = card.offsetWidth;
      s.height = card.offsetHeight;
    }
    const width = positionGraphRanks(ranks);
    for (const { hops } of paths) {
      if (hops.length < 2) continue;
      let left = 0, right = width;
      for (const { b } of hops.slice(0, -1)) {
        const row = ranks[b.rank], j = row.indexOf(b);
        left = Math.max(left, j ? row[j - 1].x + row[j - 1].width / 2 + 12 : 6);
        right = Math.min(right, j + 1 < row.length ? row[j + 1].x - row[j + 1].width / 2 - 12 : width - 6);
      }
      if (left <= right) {
        const x = Math.max(left, Math.min(right, hops[0].a.x));
        for (let i = 0; i + 1 < hops.length; i++) hops[i].b.x = x;
      }
    }
    const heights = ranks.map((row) => row.reduce((max, s) => Math.max(max, s.height), 0));
    const tops = [0];
    for (let rank = 0; rank < ranks.length; rank++) {
      const hops = gaps[rank];
      const tracks2 = [];
      const occupied = /* @__PURE__ */ new Map();
      const reserve = (x, h, room) => {
        const near = Math.round(x);
        for (let delta = 0; delta <= room; delta += 4) {
          for (const candidate of delta ? [near - delta, near + delta] : [near]) {
            if ([-2, -1, 0, 1, 2].every((dx) => !occupied.has(candidate + dx) || occupied.get(candidate + dx) === h)) {
              occupied.set(candidate, h);
              return candidate;
            }
          }
        }
        return near;
      };
      for (const h of hops) if (!h.a.vertex) occupied.set(Math.round(h.a.x), h);
      for (const h of hops) if (!h.b.vertex) h.b.x = reserve(h.b.x, h, 4);
      const port = (h, s, neighbors, other) => {
        if (!s.vertex) return Math.round(s.x);
        const pitch = Math.min(10, s.width / (neighbors.length + 1));
        const x = s.x + (neighbors.indexOf(other) - (neighbors.length - 1) / 2) * pitch;
        return reserve(x, h, Math.min(12, s.width / 2 - Math.abs(x - s.x) - 2));
      };
      for (const s of ranks[rank]) s.down.sort((a, b) => a.x - b.x);
      for (const s of ranks[rank + 1] || []) s.up.sort((a, b) => a.x - b.x);
      for (const h of hops) {
        h.start = port(h, h.a, h.a.down, h.b);
        h.end = port(h, h.b, h.b.up, h.a);
      }
      const spans = hops.filter((h) => h.start !== h.end).sort((a, b) => Math.min(a.start, a.end) - Math.min(b.start, b.end));
      for (const h of spans) {
        const left = Math.min(h.start, h.end);
        let i = tracks2.findIndex((right) => right + 5 < left);
        if (i < 0) i = tracks2.length;
        h.track = i;
        tracks2[i] = Math.max(h.start, h.end);
      }
      tops.push(tops[rank] + heights[rank] + 30 + tracks2.length * 8);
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
        if (movable) baseRects.set(v, [x, y, x + s.width, y + s.height]);
      }
    }
    baseWidth = width;
    baseHeight = height;
    setSize(width, height);
    const color = getWindow().getComputedStyle(el).getPropertyValue("--oc-line-color").trim() || "#ac4444";
    for (const { from, to, hops } of paths) {
      const shown = visible.has(from) && visible.has(to) && !from.collapsed;
      for (const h of hops) h.shown = shown;
    }
    const tracks = /* @__PURE__ */ new Map();
    for (const entry of paths) {
      const { hops } = entry;
      if (!hops[0].shown) {
        projectStroke(entry, "");
        continue;
      }
      const first = hops[0];
      const start = [first.start, tops[first.a.rank] + first.a.height];
      const points = [start];
      for (const h of hops) {
        const y = tops[h.a.rank] + heights[h.a.rank] + 16 + h.track * 8;
        points.push([h.start, y]);
        if (h.start !== h.end) points.push([h.end, y]);
        points.push([h.end, tops[h.b.rank]]);
      }
      tracks.set(entry, points);
    }
    const crossings2 = verticalSegments([...tracks.values()]);
    for (const [entry, points] of tracks) {
      const { path } = entry;
      const d = graphRoutePath(points, crossings2);
      projectStroke(entry, d);
      path.setAttribute("stroke", color);
      path.setAttribute("fill", "none");
      if (movable) {
        entry.route = simplifyGraphRoute(points);
        entry.basePath = d;
      }
    }
    if (movable) {
      const shown = shownPaths(), upright = verticalSegments(shown.map((entry) => entry.route));
      for (const entry of shown) entry.crossedPath = graphRoutePath(entry.route, upright);
      const restored = !(move?.started || [...baseRects.keys()].some((v) => v.data.graphPosition)) || applyPositions(move?.started ? move : void 0);
      chart.interaction.placementBlocked = !restored;
      el.classList.toggle("graph-placement-blocked", !restored);
    }
  };
  graph.refresh = () => {
    visible = visibleGraph(graph, chart.options.visibleLevel);
    for (const v of graph.order) {
      const shown = visible.has(v);
      cards.get(v).classList.toggle("hidden", !shown);
      const button = toggles.get(v);
      if (button) {
        button.textContent = v.collapsed ? "+" : "\u2212";
        button.setAttribute("aria-expanded", String(!v.collapsed));
        button.setAttribute("aria-label", `${v.collapsed ? "Expand" : "Collapse"} reports: ${v.data[chart.options.nodeTitle] ?? v.data[chart.options.nodeId]}`);
      }
    }
    const selection = chart.interaction.selection();
    const focused = chart.interaction.focus ?? selection;
    graph.highlight?.(focused && graph.byId.get(String(focused[chart.options.nodeId])));
    draw();
    chart.scheduleMinimapUpdate(true);
  };
  draw();
  graph.refresh();
  if (chart.options.graphDraggable) {
    stage.classList.add("graph-draggable");
    const local = (event) => {
      const point = new win.DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
      return [point.x, point.y];
    };
    const notify = (name, current) => {
      for (const [vertex, [left, top]] of current.origins) {
        graphMoveEvent(chart, cards.get(vertex), name, vertex, left + current.dx, top + current.dy, current.blocked);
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
      const dy = movable === "horizontal" ? 0 : clampValue(Math.round(point[1] - current.point[1]), current.minY, current.maxY);
      current.blocked = current.origins.size > 0 && !applyPositions({ ...current, dx, dy });
      if (!current.blocked) {
        current.dx = dx;
        current.dy = dy;
        positionBoxes(current);
      }
      stage.classList.toggle("graph-drop-blocked", current.blocked);
      if (!current.blocked) notify("orgchart:graphdrag", current);
    };
    el.addEventListener("pointerdown", (event) => {
      if (move || event.defaultPrevented || !event.isPrimary || event.button !== 0 || !isElementNode(event.target) || event.target.closest(`${editingControl}, [data-no-graph-drag], .oc-text-resize`)) return;
      const item = event.target.closest(clipboardItem);
      if (!item || item.closest(".orgchart") !== el || chart.disposeClipboard && (event.ctrlKey || event.metaKey)) return;
      const selection = graphSelection(chart, el);
      const items = selection.includes(item) ? selection : [item];
      if (items.length < 2 && !vertexAt(item)) return;
      const origins = /* @__PURE__ */ new Map(), boxes = /* @__PURE__ */ new Map();
      let minX = -Infinity, minY = -Infinity, maxX = Infinity, maxY = Infinity;
      for (const member of items) {
        const x = member.offsetLeft, y = member.offsetTop;
        minX = Math.max(minX, -x);
        minY = Math.max(minY, -y);
        const vertex = vertexAt(member);
        if (vertex) origins.set(vertex, [x, y]);
        else {
          boxes.set(member, [x, y]);
          maxX = Math.min(maxX, Math.max(0, chart.textLayer.clientWidth - member.offsetWidth - x));
          maxY = Math.min(maxY, Math.max(0, chart.textLayer.clientHeight - member.offsetHeight - y));
        }
      }
      if (items.length > 1) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      move = {
        origins,
        boxes,
        dx: 0,
        dy: 0,
        minX,
        minY,
        maxX,
        maxY,
        point: local(event),
        pointer: event.pointerId,
        started: false,
        blocked: false
      };
      event.target.setPointerCapture(event.pointerId);
    }, { capture: true, signal });
    el.addEventListener("pointermove", (event) => {
      const current = move;
      if (!current || current.pointer !== event.pointerId) return;
      if (current.boxes.size) event.stopPropagation();
      const point = local(event);
      if (!current.started) {
        if (Math.hypot(point[0] - current.point[0], point[1] - current.point[1]) < 4) return;
        stage.classList.add("graph-dragging");
        current.started = true;
      }
      if (frame !== void 0) win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => {
        frame = void 0;
        update(current, point);
      });
    }, { capture: true, signal });
    const finish = (event, commit) => {
      const current = move;
      if (!current || event.pointerId !== current.pointer) return;
      move = void 0;
      if (!current.started) {
        if (commit && current.origins.size + current.boxes.size > 1 && isElementNode(event.target)) {
          for (const member of graphSelection(chart, el)) markSelection(chart, member, false);
          changeGraphSelection(chart, []);
          event.target.closest(clipboardItem)?.focus({ preventScroll: true });
        }
        return;
      }
      if (frame !== void 0) {
        win.cancelAnimationFrame(frame);
        frame = void 0;
      }
      if (commit) update(current, local(event));
      const changed = commit && (current.dx !== 0 || current.dy !== 0);
      stage.classList.remove("graph-dragging", "graph-drop-blocked");
      if (commit) {
        suppressClick = true;
        win.setTimeout(() => {
          suppressClick = false;
        }, 0);
      } else {
        applyPositions();
        current.dx = current.dy = 0;
        positionBoxes(current);
        notify("orgchart:graphdrag", current);
      }
      if (!changed) chart.scheduleMinimapUpdate(true);
      if (changed) {
        moveGraph(chart, current.origins, current.dx, current.dy);
        notify("orgchart:graphmove", current);
      }
    };
    el.addEventListener("pointerup", (event) => finish(event, true), { signal });
    el.addEventListener("pointercancel", (event) => finish(event, false), { signal });
    el.addEventListener("lostpointercapture", (event) => finish(event, false), { signal });
    el.addEventListener("click", (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, { capture: true, signal });
  }
  const Resize = getWindow().ResizeObserver;
  let observer;
  if (Resize) {
    observer = new Resize(draw);
    observer.observe(el);
    for (const card of cards.values()) observer.observe(card);
  }
  graph.dispose = () => {
    strokes.delete(graph);
    listeners.abort();
    observer?.disconnect();
    if (frame !== void 0) win.cancelAnimationFrame(frame);
  };
}
var strokes;
var init_DOMGraph = __esm({
  "src/renderers/DOMGraph.ts"() {
    "use strict";
    init_Commands();
    init_Elements();
    init_NodeRef();
    init_Clipboard();
    init_SelectionProjection();
    init_CanvasView();
    init_Drawing();
    init_GraphGeometry();
    strokes = /* @__PURE__ */ new WeakMap();
  }
});

// src/renderers/DOMControls.ts
function toggleDomFamily(chart, target, relation, hide, direction) {
  const view = chart.tree?.groupsView;
  const card = renderedNode(chart, target);
  if (!view || !card || card.closest(".hidden")) return;
  view.change(getState(card, "sourceData"), relation, hide, direction);
  applyFamilyVisibility(chart);
}
var controlMethods;
var init_DOMControls = __esm({
  "src/renderers/DOMControls.ts"() {
    "use strict";
    init_Elements();
    init_NodeRef();
    init_LayoutRules();
    init_TreeData();
    init_TreeAdapter();
    init_DOMFamily();
    init_DOMNodes();
    controlMethods = {
      hideParentEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const animatedNodeElement = getElement(event.animatedNode || nativeEvent.animatedNode || nativeEvent.target);
        const parentElement = getElement(event.parent || nativeEvent.parent);
        if (animatedNodeElement && animatedNodeElement.classList) {
          animatedNodeElement.classList.remove("sliding");
        }
        if (parentElement && parentElement.classList) {
          parentElement.classList.add("hidden");
        }
      },
      // recursively hide the ancestor node and sibling nodes of the specified node
      showParentEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const animatedNodeElement = getElement(event.animatedNode || nativeEvent.animatedNode || nativeEvent.target);
        const nodeElement = getElement(event.node || nativeEvent.node);
        if (animatedNodeElement && animatedNodeElement.classList) {
          animatedNodeElement.classList.remove("sliding");
        }
        this.refreshNodeControls(nodeElement);
      },
      // show the parent node of the specified node
      stopAjax: function(nodeLevelEl) {
        const nodeLevelElement = getElement(nodeLevelEl);
        let chartElement;
        if (!nodeLevelElement || !nodeLevelElement.querySelector(".spinner")) {
          return;
        }
        chartElement = nodeLevelElement.closest(".orgchart");
        if (chartElement) {
          setState(chartElement, "inAjax", false);
        }
      },
      isVisibleNode: function(index, elem) {
        return this.getNodeState(elem).visible;
      },
      isCompactDescendant: function(index, elem) {
        return !!(elem && elem.parentElement && elem.parentElement.matches(".node.compact"));
      },
      // do some necessary cleanup tasks when hide animation is finished
      hideChildrenEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const nodeElement = getElement(event.node || nativeEvent.node);
        const animatedNodeElements = event.animatedNodes || nativeEvent.animatedNodes;
        getElements(animatedNodeElements).forEach(function(animatedNodeEl) {
          let lowerNodesElement;
          if (animatedNodeEl.classList) {
            animatedNodeEl.classList.remove("sliding");
          }
          lowerNodesElement = animatedNodeEl && typeof animatedNodeEl.closest === "function" ? animatedNodeEl.closest(".nodes") : null;
          if (lowerNodesElement && lowerNodesElement.classList) {
            lowerNodesElement.classList.add("hidden");
          }
        });
        this.refreshNodeControls(nodeElement);
      },
      // recursively hide the descendant nodes of the specified node
      //
      showChildrenEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const nodeElement = getElement(event.node || nativeEvent.node);
        const animatedNodeElements = event.animatedNodes || nativeEvent.animatedNodes;
        getElements(animatedNodeElements).forEach(function(animatedNodeEl) {
          if (animatedNodeEl.classList) {
            animatedNodeEl.classList.remove("sliding");
          }
        });
        this.refreshNodeControls(nodeElement);
      },
      // show the children nodes of the specified node
      //
      hideSiblingsEnd: function(event) {
        const orgChart = this;
        const nativeEvent = event.originalEvent || event;
        const nodeElement = getElement(event.node || nativeEvent.node);
        const nodeContainerElement = getElement(event.nodeContainer || nativeEvent.nodeContainer);
        let direction = typeof event.direction !== "undefined" ? event.direction : nativeEvent.direction;
        const animatedNodeElements = event.animatedNodes || nativeEvent.animatedNodes;
        if (typeof direction === "undefined") {
          direction = nativeEvent.direction;
        }
        let siblingElements = [];
        let currentSiblingElement;
        if (nodeContainerElement) {
          if (direction === "left") {
            currentSiblingElement = nodeContainerElement.previousElementSibling;
            while (currentSiblingElement) {
              if (!currentSiblingElement.classList.contains("hidden")) {
                siblingElements.push(currentSiblingElement);
              }
              currentSiblingElement = currentSiblingElement.previousElementSibling;
            }
          } else if (direction === "right") {
            currentSiblingElement = nodeContainerElement.nextElementSibling;
            while (currentSiblingElement) {
              if (!currentSiblingElement.classList.contains("hidden")) {
                siblingElements.push(currentSiblingElement);
              }
              currentSiblingElement = currentSiblingElement.nextElementSibling;
            }
          } else if (nodeContainerElement.parentElement) {
            siblingElements = childrenOf(nodeContainerElement.parentElement).filter(function(childEl) {
              return childEl !== nodeContainerElement;
            });
          }
        }
        getElements(animatedNodeElements).forEach(function(animatedNodeEl) {
          if (animatedNodeEl.classList) {
            animatedNodeEl.classList.remove("sliding");
          }
        });
        siblingElements.forEach(function(siblingElement) {
          findAll(siblingElement, ".node").filter(function(siblingNodeEl) {
            return siblingNodeEl.parentElement !== siblingElement && orgChart.isVisibleNode(0, siblingNodeEl);
          }).forEach(function(siblingNodeEl) {
            siblingNodeEl.classList.remove("slide-left", "slide-right");
            if (!orgChart.options.compact) {
              siblingNodeEl.classList.add("slide-up");
            }
          });
          findAll(siblingElement, ".nodes, .vertical").forEach(function(descendantEl) {
            descendantEl.classList.add("hidden");
          });
          siblingElement.classList.add("hidden");
        });
        getElements(event.siblingNodes || nativeEvent.siblingNodes).forEach(function(siblingNodeEl) {
          siblingNodeEl.classList.add("hidden");
        });
        if (nodeElement && this.isInAction(nodeElement)) {
          this.switchHorizontalArrow(nodeElement);
        }
      },
      // hide the sibling nodes of the specified node
      //
      showSiblingsEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const nodeElement = getElement(event.node || nativeEvent.node);
        const visibleNodeElements = event.visibleNodes || nativeEvent.visibleNodes;
        getElements(visibleNodeElements).forEach(function(visibleNodeEl) {
          if (visibleNodeEl.classList) {
            visibleNodeEl.classList.remove("sliding");
          }
        });
        this.refreshNodeControls(nodeElement);
      },
      //
      showRelatedParentEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const animatedNodeElement = getElement(event.animatedNode || nativeEvent.animatedNode || nativeEvent.target);
        if (animatedNodeElement && animatedNodeElement.classList) {
          animatedNodeElement.classList.remove("sliding");
        }
      },
      // show the sibling nodes of the specified node
      // start up loading status for requesting new nodes
      startLoading: function(edgeEl) {
        const edgeElement = getElement(edgeEl);
        const chartElement = this.chart;
        let nodeElement;
        let spinnerElement;
        if (!edgeElement || !chartElement) {
          return false;
        }
        if (typeof getState(chartElement, "inAjax") !== "undefined" && getState(chartElement, "inAjax") === true) {
          return false;
        }
        edgeElement.classList.add("hidden");
        nodeElement = edgeElement.parentElement;
        if (nodeElement) {
          setState(nodeElement, "loadingEdge", edgeElement);
          nodeElement.insertAdjacentHTML("beforeend", `<i class="${this.options.icons.theme} ${this.options.icons.spinner} spinner"></i>`);
          spinnerElement = childrenOf(nodeElement).find(function(childEl) {
            return childEl.classList && childEl.classList.contains("spinner");
          }) || null;
          childrenOf(nodeElement).forEach(function(childEl) {
            if (childEl !== spinnerElement && "style" in childEl) {
              const style = childEl.style;
              setState(childEl, "loadingOriginalOpacity", style.opacity);
              style.opacity = "0.2";
            }
          });
        }
        setState(chartElement, "inAjax", true);
        findAll(getDocument(), ".oc-export-btn").filter(function(exportButtonEl) {
          return !getState(exportButtonEl, "orgChart") || getState(exportButtonEl, "orgChart") === this;
        }, this).forEach(function(exportButtonEl) {
          exportButtonEl.disabled = true;
        });
        return true;
      },
      // terminate loading status for requesting new nodes
      endLoading: function(edgeEl) {
        const edgeElement = getElement(edgeEl);
        let nodeElement;
        const chartElement = this.chart;
        if (!edgeElement || !chartElement) {
          return;
        }
        nodeElement = edgeElement.parentElement;
        edgeElement.classList.remove("hidden");
        if (nodeElement) {
          findAll(nodeElement, ".spinner").forEach(function(spinnerEl) {
            spinnerEl.remove();
          });
          childrenOf(nodeElement).forEach(function(childEl) {
            if (!("style" in childEl)) return;
            const style = childEl.style;
            style.opacity = getState(childEl, "loadingOriginalOpacity") || "";
            if (!style.cssText) {
              childEl.removeAttribute("style");
            }
          });
          setState(nodeElement, "loadingEdge", null);
          if (this.isInAction(nodeElement)) {
            this.nodeEnterLeaveHandler({ type: "mouseenter", node: nodeElement });
          } else {
            this.removeNodeControls(nodeElement);
          }
        }
        setState(chartElement, "inAjax", false);
        findAll(getDocument(), ".oc-export-btn").filter(function(exportButtonEl) {
          return !getState(exportButtonEl, "orgChart") || getState(exportButtonEl, "orgChart") === this;
        }, this).forEach(function(exportButtonEl) {
          exportButtonEl.disabled = false;
        });
      },
      // whether the cursor is hovering over the node
      isInAction: function(nodeEl) {
        const nodeElement = getElement(nodeEl);
        return !!nodeElement && nodeElement.classList.contains("controls-active");
      },
      renderNodeControls: function(nodeEl) {
        const nodeElement = getElement(nodeEl);
        if (!nodeElement || !this.isInAction(nodeElement) || getState(nodeElement, "loadingEdge") || getState(nodeElement, "updatingControls")) {
          return;
        }
        const data = getState(nodeElement, "sourceData") || {};
        const opts = this.options;
        const icons = opts.icons;
        const hasChildren = this.getNodeState(nodeElement, "children").exist;
        const isVertical = data.vertical || opts.verticalLevel && data.level >= opts.verticalLevel || !!nodeElement.closest(".nodes.vertical");
        const controls = [];
        if (isVertical) {
          if (hasChildren) {
            controls.push(`<i class="toggleBtn ${icons.theme}"></i>`);
          }
        } else if (data.hybrid) {
          if (hasChildren) {
            controls.push(`<i class="edge verticalEdge bottomEdge ${icons.theme}"></i>`);
          }
        } else if (usesCompactLayout(data, opts, data.level)) {
          if (hasChildren) {
            const isLoose = nodeElement.classList.contains("looseMode");
            controls.push(`<i class="${icons.theme} ${icons.backToCompact} backToCompactSymbol${isLoose ? "" : " hidden"}"></i>`);
            controls.push(`<i class="${icons.theme} ${icons.backToLoose} backToLooseSymbol${isLoose ? " hidden" : ""}"></i>`);
          }
        } else if (!data.associatedCompact) {
          if (this.getNodeState(nodeElement, "parent").exist) {
            controls.push(`<i class="edge verticalEdge topEdge ${icons.theme}"></i>`);
          }
          if (this.getNodeState(nodeElement, "siblings").exist) {
            controls.push(`<i class="edge horizontalEdge rightEdge ${icons.theme}"></i>`);
            controls.push(`<i class="edge horizontalEdge leftEdge ${icons.theme}"></i>`);
          }
          if (this.getNodeState(getChildControlNode(nodeElement), "children").exist) {
            controls.push(`<i class="edge verticalEdge bottomEdge ${icons.theme}"></i>`);
          }
        }
        const controlClasses = ["topEdge", "bottomEdge", "leftEdge", "rightEdge", "toggleBtn", "backToCompactSymbol", "backToLooseSymbol"];
        const newControls = createNodesFromHtml(controls.join("")).filter((node) => isHtmlElement(node));
        const desiredClasses = newControls.map(function(control) {
          return controlClasses.find(function(className) {
            return control.classList.contains(className);
          });
        });
        setState(nodeElement, "updatingControls", true);
        try {
          childrenOf(nodeElement).filter(function(child) {
            return controlClasses.some(function(className) {
              return child.classList.contains(className);
            }) && !desiredClasses.some(function(className) {
              return className !== void 0 && child.classList.contains(className);
            });
          }).forEach(function(control) {
            control.remove();
          });
          newControls.forEach(function(control, index) {
            const existingControl = nodeElement.querySelector(":scope > ." + desiredClasses[index]);
            const label = desiredClasses[index] === "topEdge" ? "Toggle parent nodes" : desiredClasses[index] === "leftEdge" || desiredClasses[index] === "rightEdge" ? "Toggle sibling nodes" : desiredClasses[index] === "backToCompactSymbol" ? "Use compact layout" : desiredClasses[index] === "backToLooseSymbol" ? "Expand compact layout" : "Toggle child nodes";
            if (existingControl) {
              existingControl.className = control.className;
            } else {
              control.tabIndex = 0;
              control.setAttribute("role", "button");
              control.setAttribute("aria-label", label);
              control.title = label;
              nodeElement.insertBefore(control, nodeElement.querySelector(":scope > .node"));
            }
          });
        } finally {
          setState(nodeElement, "updatingControls", false);
        }
      },
      removeNodeControls: function(nodeEl) {
        const nodeElement = getElement(nodeEl);
        if (!nodeElement || getState(nodeElement, "updatingControls")) {
          return;
        }
        setState(nodeElement, "updatingControls", true);
        try {
          childrenOf(nodeElement).filter(function(child) {
            return child.matches(".edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol") && child !== getState(nodeElement, "loadingEdge");
          }).forEach(function(control) {
            control.remove();
          });
        } finally {
          setState(nodeElement, "updatingControls", false);
        }
      },
      refreshNodeControls: function(nodeEl) {
        const nodeElement = getElement(nodeEl);
        const familyElement = nodeElement ? nodeElement.parentElement : null;
        const relatedNodes = familyElement && familyElement.classList.contains("couple") ? childrenOf(familyElement).filter(isHtmlElement).filter(function(element) {
          return element.classList.contains("node");
        }) : nodeElement ? [nodeElement] : [];
        relatedNodes.forEach(function(relatedNode) {
          const titleElement = relatedNode.querySelector(":scope > .title");
          const symbol = titleElement ? titleElement.querySelector(".parentNodeSymbol") : null;
          const hasChildren = this.getNodeState(getChildControlNode(relatedNode), "children").exist;
          if (titleElement && hasChildren && !symbol) {
            titleElement.insertAdjacentHTML("afterbegin", `<i class="${this.options.icons.theme} ${this.options.icons.parentNode} parentNodeSymbol"></i>`);
          } else if (!hasChildren && symbol) {
            symbol.remove();
          }
        }, this);
        if (this.chart) {
          findAll(this.chart, ".node.controls-active").forEach(function(activeNode) {
            this.nodeEnterLeaveHandler({ type: "mouseenter", node: activeNode });
          }, this);
        }
      },
      //
      switchVerticalArrow: function(arrowEl) {
        const arrowElement = getElement(arrowEl);
        if (!arrowElement || !arrowElement.classList) {
          return;
        }
        arrowElement.classList.toggle(this.options.icons.expandToUp);
        arrowElement.classList.toggle(this.options.icons.collapseToDown);
      },
      //
      switchHorizontalArrow: function(nodeEl) {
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
        hierarchyElement = nodeElement.closest(".hierarchy");
        siblingsContainerElement = nodeElement.closest(".nodes");
        leftEdgeElement = childrenOf(nodeElement).find(function(childEl) {
          return childEl.classList && childEl.classList.contains("leftEdge");
        }) || null;
        rightEdgeElement = childrenOf(nodeElement).find(function(childEl) {
          return childEl.classList && childEl.classList.contains("rightEdge");
        }) || null;
        const groups = this.tree?.groupsView;
        if (opts.toggleSiblingsResp && groups) {
          const member = getState(nodeElement, "sourceData");
          if (this.nodeIndex.get(member) !== nodeElement) return;
          if (leftEdgeElement) setSideArrow(leftEdgeElement, true, groups.sideVisible(member, true), opts.icons);
          if (rightEdgeElement) setSideArrow(rightEdgeElement, false, groups.sideVisible(member, false), opts.icons);
        } else if (opts.toggleSiblingsResp && (typeof opts.ajaxURL === "undefined" || siblingsContainerElement && getState(siblingsContainerElement, "siblingsLoaded"))) {
          previousSiblingElement = hierarchyElement ? hierarchyElement.previousElementSibling : null;
          if (previousSiblingElement && leftEdgeElement) {
            leftEdgeElement.setAttribute("aria-expanded", String(!previousSiblingElement.classList.contains("hidden")));
            leftEdgeElement.classList.toggle(opts.icons.collapseToLeft, previousSiblingElement.classList.contains("hidden"));
            leftEdgeElement.classList.toggle(opts.icons.expandToRight, !previousSiblingElement.classList.contains("hidden"));
          }
          nextSiblingElement = hierarchyElement ? hierarchyElement.nextElementSibling : null;
          if (nextSiblingElement && rightEdgeElement) {
            rightEdgeElement.setAttribute("aria-expanded", String(!nextSiblingElement.classList.contains("hidden")));
            rightEdgeElement.classList.toggle(opts.icons.expandToRight, nextSiblingElement.classList.contains("hidden"));
            rightEdgeElement.classList.toggle(opts.icons.collapseToLeft, !nextSiblingElement.classList.contains("hidden"));
          }
        } else {
          const sibsVisible = this.getNodeState(nodeElement, "siblings").visible;
          if (leftEdgeElement) {
            leftEdgeElement.setAttribute("aria-expanded", String(sibsVisible));
            leftEdgeElement.classList.toggle(opts.icons.expandToRight, sibsVisible);
            leftEdgeElement.classList.toggle(opts.icons.collapseToLeft, !sibsVisible);
          }
          if (rightEdgeElement) {
            rightEdgeElement.setAttribute("aria-expanded", String(sibsVisible));
            rightEdgeElement.classList.toggle(opts.icons.collapseToLeft, sibsVisible);
            rightEdgeElement.classList.toggle(opts.icons.expandToRight, !sibsVisible);
          }
        }
      },
      //
      repaint: function(node) {
        return node?.offsetWidth;
      },
      bindNodeEvents: function(chartElement) {
        const controlSelector = ".edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol";
        const hoveredNodes = /* @__PURE__ */ new WeakSet();
        let keyboardNode = null;
        const route = function(event) {
          const target = event.target;
          if (!isElementNode(target)) return;
          const node = target.closest(".node");
          if (!node || node.closest(".orgchart") !== chartElement) {
            return;
          }
          const control = target.closest(controlSelector);
          const routed = { node, compactNode: node, edge: control, toggleButton: control, originalEvent: event };
          if (event.type === "transitionend" || event.type === "transitioncancel") {
            if (target === node && event.propertyName && ["transform", "opacity"].includes(event.propertyName)) {
              this.scheduleMinimapUpdate(true);
            }
          } else if (["mouseenter", "mouseleave"].includes(event.type)) {
            if (isNode(event.relatedTarget) && node.contains(event.relatedTarget)) {
              return;
            }
            if (event.type === "mouseenter") {
              hoveredNodes.add(node);
            } else {
              hoveredNodes.delete(node);
              if (keyboardNode === node) return;
            }
            this.nodeEnterLeaveHandler(routed);
          } else if (event.type === "focusin") {
            keyboardNode = node;
            this.nodeEnterLeaveHandler(routed);
          } else if (event.type === "focusout") {
            if (isElementNode(event.relatedTarget) && event.relatedTarget.closest(".node") === node) return;
            if (keyboardNode === node) keyboardNode = null;
            if (!hoveredNodes.has(node)) this.nodeEnterLeaveHandler(routed);
          } else if (event.type === "keydown") {
            if (keyboardNode !== node && ["Tab", "Enter", " "].includes(event.key || "")) {
              keyboardNode = node;
              this.nodeEnterLeaveHandler(routed);
            }
            if (control && control.parentElement === node && (event.key === "Enter" || event.key === " ")) {
              event.preventDefault();
              control.click();
              if (control.matches(".backToCompactSymbol.hidden, .backToLooseSymbol.hidden")) {
                node.querySelector(":scope > .backToCompactSymbol:not(.hidden), :scope > .backToLooseSymbol:not(.hidden)")?.focus();
              }
            }
          } else {
            if (event.detail && keyboardNode === node) keyboardNode = null;
            this.nodeClickHandler(routed);
            if (!control || control.parentElement !== node) {
              return;
            }
            const handler = control.classList.contains("topEdge") ? this.topEdgeClickHandler : control.classList.contains("bottomEdge") ? this.bottomEdgeClickHandler : control.classList.contains("horizontalEdge") ? this.hEdgeClickHandler : control.classList.contains("toggleBtn") ? this.toggleVNodes : control.classList.contains("backToCompactSymbol") ? this.backToCompactHandler : this.backToLooseHandler;
            handler.call(this, routed);
          }
        }.bind(this);
        ["mouseenter", "mouseleave", "focusin", "focusout", "click", "keydown", "transitionend", "transitioncancel"].forEach(function(type) {
          chartElement.addEventListener(type, route, true);
        });
      },
      // determines how to show arrow buttons
      nodeEnterLeaveHandler: function(event) {
        const nativeEvent = event.originalEvent || event;
        const eventType = nativeEvent.type;
        const nodeElement = event.node || getElement(nativeEvent.currentTarget);
        if (!nodeElement) return;
        if (!nodeElement || getState(nodeElement, "updatingControls")) {
          return;
        }
        if (eventType === "mouseleave" || eventType === "focusout") {
          nodeElement.classList.remove("controls-active");
          this.removeNodeControls(nodeElement);
          return;
        }
        nodeElement.classList.add("controls-active");
        this.renderNodeControls(nodeElement);
        const toggle = nodeElement.querySelector(":scope > .toggleBtn");
        const topEdge = nodeElement.querySelector(":scope > .topEdge");
        const bottomEdge = nodeElement.querySelector(":scope > .bottomEdge");
        if (toggle) {
          const expanded = this.getNodeState(nodeElement, "children").visible;
          toggle.setAttribute("aria-expanded", String(expanded));
          toggle.classList.toggle(this.options.icons.collapsed, !expanded);
          toggle.classList.toggle(this.options.icons.expanded, expanded);
        }
        if (topEdge) {
          const expanded = this.getNodeState(nodeElement, "parent").visible;
          topEdge.setAttribute("aria-expanded", String(expanded));
          topEdge.classList.toggle(this.options.icons.expandToUp, !expanded);
          topEdge.classList.toggle(this.options.icons.collapseToDown, expanded);
        }
        if (bottomEdge) {
          const expanded = this.getNodeState(getChildControlNode(nodeElement), "children").visible;
          bottomEdge.setAttribute("aria-expanded", String(expanded));
          bottomEdge.classList.toggle(this.options.icons.collapseToDown, !expanded);
          bottomEdge.classList.toggle(this.options.icons.expandToUp, expanded);
        }
        if (nodeElement.querySelector(":scope > .horizontalEdge")) {
          this.switchHorizontalArrow(nodeElement);
        }
      },
      //
      nodeClickHandler: function(event) {
        const chartElement = this.chart;
        const nativeEvent = event.originalEvent || event;
        const nodeElement = event.node || getElement(nativeEvent.currentTarget);
        if (!nodeElement) return;
        if (!chartElement || !nodeElement || !nodeElement.classList) {
          return;
        }
        if (isElementNode(nativeEvent.target) && nativeEvent.target.closest(".node") !== nodeElement) {
          return;
        }
        const data = getState(nodeElement, "sourceData");
        if (this.tree && data && this.nodeIndex.get(data) === nodeElement) {
          changeSelection(this, data);
        } else {
          findAll(chartElement, ".focused").forEach((el) => el.classList.remove("focused"));
          nodeElement.classList.add("focused");
        }
        if (!this.isInAction(nodeElement)) {
          nodeElement.focus({ preventScroll: true });
        }
      },
      addAncestors: function(data, parentId) {
        requireTree(this);
        data = cloneDatasource(data);
        const rootHierarchyElement = this.chart ? this.chart.querySelector(":scope > .nodes > .hierarchy") : null;
        let originalRootChildren;
        let ancestorWrapperElement;
        let targetParentNodeElement;
        let targetSiblingsContainerElement;
        if (!rootHierarchyElement) {
          return;
        }
        this.buildHierarchy(rootHierarchyElement, data);
        originalRootChildren = childrenOf(rootHierarchyElement).slice(0, 2);
        ancestorWrapperElement = getDocument().createElement("li");
        ancestorWrapperElement.className = "hierarchy";
        rootHierarchyElement.insertBefore(ancestorWrapperElement, originalRootChildren[0] || null);
        originalRootChildren.forEach(function(childEl) {
          ancestorWrapperElement.appendChild(childEl);
        });
        targetParentNodeElement = getDocument().getElementById(String(parentId));
        targetSiblingsContainerElement = targetParentNodeElement ? (targetParentNodeElement?.parentElement ? childrenOf(targetParentNodeElement.parentElement) : []).find(function(childEl) {
          return childEl !== targetParentNodeElement && childEl.classList && childEl.classList.contains("nodes");
        }) || null : null;
        if (targetSiblingsContainerElement && targetSiblingsContainerElement !== ancestorWrapperElement.parentElement) {
          targetSiblingsContainerElement.appendChild(ancestorWrapperElement);
        }
        this.refreshNodeControls(targetParentNodeElement);
      },
      addDescendants: function(data, parentEl) {
        if (typeof parentEl !== "object") return this.addChildren(parentEl, data);
        requireTree(this);
        const orgChart = this;
        const parentElement = getElement(parentEl);
        let descendantsElement;
        if (!parentElement || !parentElement.parentElement) {
          return;
        }
        if (getState(parentElement, "sourceData")) {
          this.addChildren(parentElement, data);
          return;
        }
        data = cloneDatasource(data);
        descendantsElement = getDocument().createElement("ul");
        descendantsElement.className = "nodes";
        parentElement.after(descendantsElement);
        forEachValue(data, function() {
          const descendantHierarchyElement = getDocument().createElement("li");
          descendantHierarchyElement.className = "hierarchy";
          descendantsElement.appendChild(descendantHierarchyElement);
          orgChart.buildHierarchy(descendantHierarchyElement, this);
        });
      },
      //
      HideFirstParentEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const previousEdge = getElement(event.topEdge || nativeEvent.topEdge);
        const nodeElement = getElement(event.node || nativeEvent.node) || (previousEdge ? previousEdge.parentElement : null);
        const topEdgeElement = nodeElement ? nodeElement.querySelector(":scope > .topEdge") : null;
        if (this.isInAction(nodeElement)) {
          this.refreshNodeControls(nodeElement);
        }
      },
      // actions on clinking top edge of a node
      topEdgeClickHandler: function(event) {
        const orgChart = this;
        const nativeEvent = event.originalEvent || event;
        const nodeElement = event.node || getElement(nativeEvent.currentTarget);
        if (!nodeElement) return;
        const topEdgeElement = getElement(event.edge || nativeEvent.target);
        const parentEl = this.getParent(nodeElement);
        const parentState = this.getNodeState(nodeElement, "parent");
        let parentSliding;
        let parentHiding;
        if (parentState.exist) {
          parentSliding = !!(parentEl && parentEl.classList && parentEl.classList.contains("sliding"));
          parentHiding = !!(parentEl && parentEl.classList && parentEl.classList.contains("slide-down"));
          if (parentSliding) {
            return;
          }
          if (parentState.visible && !parentHiding) {
            this.hideParent(nodeElement);
            if (parentEl) {
              waitForTransition(parentEl, function(transitionEvent) {
                transitionEvent.node = nodeElement;
                orgChart.HideFirstParentEnd(transitionEvent);
              });
            }
            this.triggerHideEvent(nodeElement, "parent");
          } else {
            this.showParent(nodeElement);
            this.triggerShowEvent(nodeElement, "parent");
          }
        }
      },
      // actions on clinking bottom edge of a node
      bottomEdgeClickHandler: function(event) {
        const nativeEvent = event.originalEvent || event;
        const nodeElement = event.node || getElement(nativeEvent.currentTarget);
        if (!nodeElement) return;
        const childControlNode = getChildControlNode(nodeElement);
        const childrenState = this.getNodeState(childControlNode, "children");
        let childNodesContainerElement;
        let childNodeElements;
        if (childrenState.exist) {
          childNodesContainerElement = getChildNodesContainer(childControlNode);
          childNodeElements = childNodesContainerElement ? this.getChildren(childControlNode) : [];
          if (childNodeElements.some(function(childNodeEl) {
            return childNodeEl.classList.contains("sliding");
          })) {
            return;
          }
          if (childrenState.visible) {
            this.hideChildren(childControlNode);
            this.triggerHideEvent(nodeElement, "children");
          } else {
            this.showChildren(childControlNode);
            this.triggerShowEvent(nodeElement, "children");
          }
        }
      },
      // actions on clicking horizontal edges
      hEdgeClickHandler: function(event) {
        const nativeEvent = event.originalEvent || event;
        const nodeElement = event.node || getElement(nativeEvent.currentTarget);
        if (!nodeElement) return;
        const edgeElement = getElement(event.edge || nativeEvent.target);
        const opts = this.options;
        const siblingsState = this.getNodeState(nodeElement, "siblings");
        const groups = this.tree?.groupsView;
        if (opts.toggleSiblingsResp && groups && edgeElement) {
          const member = getState(nodeElement, "sourceData");
          if (this.nodeIndex.get(member) !== nodeElement) return;
          const left = edgeElement.classList.contains("leftEdge");
          const visible = groups.sideVisible(member, left);
          if (visible === void 0) return;
          const direction = left ? "left" : "right";
          if (visible) {
            this.hideSiblings(nodeElement, direction);
            this.triggerHideEvent(nodeElement, "siblings");
          } else {
            this.showSiblings(nodeElement, direction);
            this.triggerShowEvent(nodeElement, "siblings");
          }
          return;
        }
        let hierarchyElement;
        let siblingElements;
        let previousSiblingElement;
        let nextSiblingElement;
        if (siblingsState.exist) {
          hierarchyElement = nodeElement.closest(".hierarchy");
          siblingElements = hierarchyElement && hierarchyElement.parentElement ? childrenOf(hierarchyElement.parentElement).filter(function(childEl) {
            return childEl !== hierarchyElement;
          }) : [];
          if (this.getSiblings(nodeElement).some(function(siblingEl) {
            return siblingEl.classList.contains("sliding");
          }) || siblingElements.some(function(siblingEl) {
            return siblingEl.querySelector(".sliding");
          })) {
            return;
          }
          if (opts.toggleSiblingsResp) {
            previousSiblingElement = hierarchyElement ? hierarchyElement.previousElementSibling : null;
            nextSiblingElement = hierarchyElement ? hierarchyElement.nextElementSibling : null;
            if (edgeElement && edgeElement.classList && edgeElement.classList.contains("leftEdge")) {
              if (previousSiblingElement && previousSiblingElement.classList.contains("hidden")) {
                this.showSiblings(nodeElement, "left");
                this.triggerShowEvent(nodeElement, "siblings");
              } else {
                this.hideSiblings(nodeElement, "left");
                this.triggerHideEvent(nodeElement, "siblings");
              }
            } else {
              if (nextSiblingElement && nextSiblingElement.classList.contains("hidden")) {
                this.showSiblings(nodeElement, "right");
                this.triggerShowEvent(nodeElement, "siblings");
              } else {
                this.hideSiblings(nodeElement, "right");
                this.triggerHideEvent(nodeElement, "siblings");
              }
            }
          } else {
            if (siblingsState.visible) {
              this.hideSiblings(nodeElement);
              this.triggerHideEvent(nodeElement, "siblings");
            } else {
              this.showSiblings(nodeElement);
              this.triggerShowEvent(nodeElement, "siblings");
            }
          }
        }
      },
      // show the compact node's children in the compact mode
      backToCompactHandler: function(event) {
        const nativeEvent = event.originalEvent || event;
        const compactNodeEl = event.compactNode || getElement(nativeEvent.currentTarget);
        let nestedLooseModeElements;
        let backToCompactSymbolElement;
        let backToLooseSymbolElement;
        if (!compactNodeEl) {
          return;
        }
        compactNodeEl.classList.remove("looseMode");
        this.tree?.recordCollapse(compactNodeEl, true);
        const familyContainer = getChildNodesContainer(compactNodeEl);
        if (familyContainer && familyContainer.classList.contains("compact-family")) {
          familyContainer.classList.add("hidden");
        }
        nestedLooseModeElements = findAll(compactNodeEl, ".looseMode").concat(
          familyContainer ? findAll(familyContainer, ".looseMode") : []
        );
        nestedLooseModeElements.forEach((nestedLooseModeEl) => {
          this.tree?.recordCollapse(nestedLooseModeEl, true);
          const nestedBackToCompactSymbolElement = childrenOf(nestedLooseModeEl).find(function(childEl) {
            return childEl.classList && childEl.classList.contains("backToCompactSymbol");
          }) || null;
          const nestedBackToLooseSymbolElement = childrenOf(nestedLooseModeEl).find(function(childEl) {
            return childEl.classList && childEl.classList.contains("backToLooseSymbol");
          }) || null;
          nestedLooseModeEl.classList.remove("looseMode");
          const nestedContainer = getChildNodesContainer(nestedLooseModeEl);
          if (nestedContainer && nestedContainer.classList.contains("compact-family")) {
            nestedContainer.classList.add("hidden");
          }
          if (nestedBackToCompactSymbolElement) {
            nestedBackToCompactSymbolElement.classList.add("hidden");
          }
          if (nestedBackToLooseSymbolElement) {
            nestedBackToLooseSymbolElement.classList.remove("hidden");
          }
        });
        backToCompactSymbolElement = childrenOf(compactNodeEl).find(function(childEl) {
          return childEl.classList && childEl.classList.contains("backToCompactSymbol");
        }) || null;
        backToLooseSymbolElement = childrenOf(compactNodeEl).find(function(childEl) {
          return childEl.classList && childEl.classList.contains("backToLooseSymbol");
        }) || null;
        if (backToCompactSymbolElement) {
          backToCompactSymbolElement.classList.add("hidden");
        }
        if (backToLooseSymbolElement) {
          backToLooseSymbolElement.classList.remove("hidden");
        }
      },
      // show the compact node's children in the loose mode
      backToLooseHandler: function(event) {
        const nativeEvent = event.originalEvent || event;
        const compactNodeEl = event.compactNode || getElement(nativeEvent.currentTarget);
        let backToLooseSymbolElement;
        let backToCompactSymbolElement;
        if (!compactNodeEl) {
          return;
        }
        compactNodeEl.classList.add("looseMode");
        this.tree?.recordCollapse(compactNodeEl, false);
        const familyContainer = getChildNodesContainer(compactNodeEl);
        if (familyContainer && familyContainer.classList.contains("compact-family")) {
          familyContainer.classList.remove("hidden");
        }
        this.getChildren(compactNodeEl).forEach(function(childElement) {
          childElement.classList.remove("slide-up");
        });
        backToLooseSymbolElement = childrenOf(compactNodeEl).find(function(childEl) {
          return childEl.classList && childEl.classList.contains("backToLooseSymbol");
        }) || null;
        backToCompactSymbolElement = childrenOf(compactNodeEl).find(function(childEl) {
          return childEl.classList && childEl.classList.contains("backToCompactSymbol");
        }) || null;
        if (backToLooseSymbolElement) {
          backToLooseSymbolElement.classList.add("hidden");
        }
        if (backToCompactSymbolElement) {
          backToCompactSymbolElement.classList.remove("hidden");
        }
      },
      //
      expandVNodesEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const verticalNodeElements = event.vNodes || nativeEvent.vNodes;
        getElements(verticalNodeElements).forEach(function(verticalNodeEl) {
          if (verticalNodeEl.classList) {
            verticalNodeEl.classList.remove("sliding");
          }
        });
        this.refreshNodeControls(event.node || nativeEvent.node);
      },
      //
      collapseVNodesEnd: function(event) {
        const nativeEvent = event.originalEvent || event;
        const verticalNodeElements = event.vNodes || nativeEvent.vNodes;
        getElements(verticalNodeElements).forEach(function(verticalNodeEl) {
          const verticalNodesWrapperElement = verticalNodeEl && typeof verticalNodeEl.closest === "function" ? verticalNodeEl.closest("ul") : null;
          if (verticalNodeEl.classList) {
            verticalNodeEl.classList.remove("sliding");
          }
          if (verticalNodesWrapperElement && verticalNodesWrapperElement.classList) {
            verticalNodesWrapperElement.classList.add("hidden");
          }
        });
        this.refreshNodeControls(event.node || nativeEvent.node);
      },
      // event handler for toggle buttons in Hybrid(horizontal + vertical) OrgChart
      toggleVNodes: function(event) {
        const orgChart = this;
        const nativeEvent = event.originalEvent || event;
        const toggleBtnEl = event.toggleButton || getElement(nativeEvent.target);
        const descendantWrapperElement = toggleBtnEl && toggleBtnEl.parentElement ? this.tree?.family ? getChildNodesContainer(toggleBtnEl.parentElement) : toggleBtnEl.parentElement.nextElementSibling : null;
        let descendantNodeElements;
        let childNodeElements;
        if (!toggleBtnEl || !descendantWrapperElement) {
          return;
        }
        descendantNodeElements = findAll(descendantWrapperElement, ".node");
        childNodeElements = childrenOf(descendantWrapperElement).map(function(childEl) {
          return childEl.querySelector(".node");
        }).filter((node) => node !== null);
        if (childNodeElements.some(function(childNodeEl) {
          return childNodeEl.classList.contains("sliding");
        })) {
          return;
        }
        toggleBtnEl.classList.toggle(this.options.icons.collapsed);
        toggleBtnEl.classList.toggle(this.options.icons.expanded);
        const expanding = descendantWrapperElement.classList.contains("hidden") || descendantNodeElements[0]?.classList.contains("slide-up");
        if (toggleBtnEl.parentElement) this.tree?.recordCollapse(toggleBtnEl.parentElement, !expanding);
        if (expanding) {
          descendantWrapperElement.classList.remove("hidden");
          this.repaint(childNodeElements[0]);
          childNodeElements.forEach(function(childNodeEl) {
            childNodeEl.classList.add("sliding");
            childNodeEl.classList.remove("slide-up");
          });
          if (childNodeElements[0]) {
            waitForTransition(childNodeElements[0], function(transitionEvent) {
              transitionEvent.node = toggleBtnEl.parentElement;
              transitionEvent.vNodes = childNodeElements;
              orgChart.expandVNodesEnd(transitionEvent);
            });
          }
        } else {
          descendantNodeElements.forEach(function(descendantNodeEl) {
            descendantNodeEl.classList.add("sliding", "slide-up");
          });
          if (descendantNodeElements[0]) {
            waitForTransition(descendantNodeElements[0], function(transitionEvent) {
              transitionEvent.node = toggleBtnEl.parentElement;
              transitionEvent.vNodes = descendantNodeElements;
              orgChart.collapseVNodesEnd(transitionEvent);
            });
          }
          descendantNodeElements.forEach(function(descendantNodeEl) {
            findAll(descendantNodeEl, ".toggleBtn").forEach(function(nestedToggleBtnEl) {
              nestedToggleBtnEl.classList.remove(this.options.icons.collapsed, this.options.icons.expanded);
            }, this);
          }, this);
        }
      }
      //
    };
  }
});

// src/renderers/DOMNodes.ts
function prepareDomCard(chart, id, draft, patch) {
  const node = renderedNode(chart, id);
  if (!node) throw new RangeError(`Node ID not found: ${id}`);
  const opts = chart.options;
  const { colors, title: titleText, content: contentText } = describeCard(draft, opts);
  const fragment = opts.nodeTemplate ? node.ownerDocument.createElement("template") : void 0;
  if (fragment && opts.nodeTemplate) fragment.innerHTML = describeTemplate(draft, opts.nodeTemplate).html;
  return () => {
    const keys = Object.keys(patch);
    const updates = patch;
    if (fragment) {
      const parts = templateParts.get(node) || [];
      const nextParts = Array.from(fragment.content.childNodes);
      node.insertBefore(fragment.content, parts.find((part) => part.parentNode === node) || node.firstChild);
      parts.forEach((part) => {
        if (part.parentNode === node) part.remove();
      });
      templateParts.set(node, nextParts);
    } else {
      if (keys.includes(opts.nodeTitle)) {
        const title = node.querySelector(":scope > .title");
        if (title) renderFieldText(title, titleText);
      }
      if (opts.nodeContent !== void 0 && keys.includes(opts.nodeContent)) {
        const content = node.querySelector(":scope > .content");
        if (content) renderFieldText(content, contentText);
      }
    }
    applyPatch(getState(node, "nodeData"), updates);
    if (opts.nodeStyle) styleCard(node, colors);
    return node;
  };
}
function renderedNode(owner, target) {
  if (typeof target !== "string" && typeof target !== "number") return getElement(target);
  const chart = owner.chart;
  if (!chart) return null;
  const domId = String(target);
  const ownsNode = (el) => !!el && el.id === domId && chart.contains(el) && owner.nodeIndex.get(getState(el, "sourceData")) === el;
  const candidate = chart.ownerDocument.getElementById(domId);
  return ownsNode(candidate) ? candidate : findAll(chart, ".node[id]").find(ownsNode) ?? null;
}
var domNodes;
var init_DOMNodes = __esm({
  "src/renderers/DOMNodes.ts"() {
    "use strict";
    init_Changes();
    init_Controller();
    init_Elements();
    init_DOMControls();
    init_Hierarchy();
    init_TreeData();
    init_TreeAdapter();
    init_CardStyle();
    init_Drawing();
    init_DOMGraph();
    domNodes = {
      getHierarchy: function(includeNodeData = false) {
        const chartElement = this.chart;
        let nodeElements;
        includeNodeData = includeNodeData !== null && includeNodeData !== void 0 ? includeNodeData : false;
        if (!chartElement) {
          return "Error: orgchart does not exist";
        } else {
          nodeElements = chartElement ? findAll(chartElement, ".node") : [];
          if (!nodeElements.length) {
            return "Error: nodes do not exist";
          } else {
            if (nodeElements.some(function(nodeEl) {
              return !nodeEl.id;
            })) {
              return missingId;
            }
          }
        }
        const datasource = getState(chartElement, "datasource");
        if (Array.isArray(datasource)) {
          const exportFamily = (groups) => groups.map((group) => group.map((data) => {
            const node = this.nodeIndex.get(data);
            if (!node) throw new Error("Missing rendered family member");
            const result = {
              ...includeNodeData ? getState(node, "nodeData") : {},
              id: node.id
            };
            if (data.children && data.children.length) {
              result.children = isFamilySource(data.children) ? exportFamily(data.children) : data.children.map((childData) => this.loopChart(this.nodeIndex.get(childData), includeNodeData));
            }
            return result;
          }));
          return exportFamily(datasource);
        }
        return collectHierarchy(this, nodeElements[0], includeNodeData);
      },
      getNodeState: function(nodeEl, relation) {
        const nodeElement = renderedNode(this, nodeEl);
        if (!nodeElement || !nodeElement.classList || !nodeElement.classList.contains("node")) {
          return { "exist": false, "visible": false };
        }
        relation = relation || "self";
        if (relation === "parent") {
          if (this.graph) {
            const parents = this.getParents(nodeElement);
            return { exist: parents.length > 0, visible: parents.some((parent) => !parent.closest(".hidden")) };
          }
          const parentElement = this.getParent(nodeElement);
          return { exist: !!parentElement, visible: !!parentElement && this.getNodeState(parentElement).visible };
        } else if (relation === "children") {
          const childElements = this.getChildren(nodeElement);
          const childContainer = getChildNodesContainer(nodeElement);
          return {
            exist: childElements.length > 0 || !!childContainer,
            visible: childElements.length > 0 ? childElements.some(function(childElement) {
              return this.getNodeState(childElement).visible;
            }, this) : !!childContainer && !childContainer.closest(".hidden") && this.getNodeState(nodeElement).visible
          };
        } else if (relation === "siblings") {
          const view = this.tree?.groupsView;
          if (view && (typeof nodeEl !== "object" || this.options.toggleSiblingsResp)) {
            const groups = view.peers(getState(nodeElement, "sourceData"));
            return { exist: !!groups.length, visible: !!groups.length && groups.every((group) => {
              const peer = this.nodeIndex.get(group[0]);
              return !!peer && !peer.closest(".hidden");
            }) };
          }
          const siblingElements = this.getSiblings(nodeElement);
          return {
            exist: siblingElements.length > 0,
            visible: siblingElements.length > 0 && siblingElements.every(function(siblingElement) {
              return this.getNodeState(siblingElement).visible;
            }, this)
          };
        }
        const collapsedCompactAncestor = nodeElement.parentElement ? nodeElement.parentElement.closest(".node.compact:not(.looseMode)") : null;
        return { exist: true, visible: !nodeElement.closest(".hidden") && !collapsedCompactAncestor };
      },
      hideParent: function(nodeEl) {
        if (this.tree?.family) return toggleDomFamily(this, nodeEl, "parent", true);
        requireTree(this);
        const nodeElement = renderedNode(this, nodeEl);
        let parentEl;
        let chartElement;
        let hierarchyElement;
        if (!nodeElement) {
          return;
        }
        parentEl = this.getParent(nodeElement);
        chartElement = nodeElement.closest(".orgchart");
        hierarchyElement = nodeElement.closest(".hierarchy");
        if (parentEl && parentEl.querySelector && parentEl.querySelector(".spinner")) {
          if (chartElement) {
            setState(chartElement, "inAjax", false);
          }
        }
        if (this.getNodeState(nodeElement, "siblings").visible) {
          this.hideSiblings(nodeElement);
        }
        if (hierarchyElement) {
          hierarchyElement.classList.add("isAncestorsCollapsed");
        }
        if (!parentEl) return;
        if (this.getNodeState(parentEl).visible) {
          parentEl.classList.add("sliding", "slide-down");
          waitForTransition(parentEl, function(event) {
            event.animatedNode = parentEl;
            event.parent = parentEl;
            ChartConstructor.prototype.hideParentEnd(event);
          });
        }
        if (this.getNodeState(parentEl, "parent").visible) {
          this.hideParent(parentEl);
        }
      },
      showParent: function(nodeEl) {
        if (this.tree?.family) return toggleDomFamily(this, nodeEl, "parent", false);
        requireTree(this);
        const orgChart = this;
        const nodeElement = renderedNode(this, nodeEl);
        let parentEl;
        let hierarchyElement;
        if (!nodeElement) {
          return;
        }
        parentEl = this.getParent(nodeElement);
        hierarchyElement = nodeElement.closest(".hierarchy");
        if (parentEl && parentEl.classList) {
          parentEl.classList.remove("hidden");
        }
        if (hierarchyElement) {
          hierarchyElement.classList.remove("isAncestorsCollapsed");
        }
        this.repaint(parentEl);
        if (parentEl && parentEl.classList) {
          parentEl.classList.add("sliding");
          parentEl.classList.remove("slide-down");
          waitForTransition(parentEl, function(event) {
            event.animatedNode = parentEl;
            event.node = nodeElement;
            orgChart.showParentEnd(event);
          });
        }
      },
      hideChildren: function(nodeEl) {
        const nodeElement = renderedNode(this, nodeEl);
        if (this.graph && nodeElement) {
          setGraphCollapsed(this, nodeElement, true);
          return;
        }
        if (nodeElement?.classList.contains("compact")) {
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
        hierarchyElement = nodeElement.closest(".hierarchy");
        lowerLevelElement = getChildNodesContainer(nodeElement);
        if (!lowerLevelElement) {
          return;
        }
        this.tree?.recordCollapse(nodeElement, true);
        if (hierarchyElement) {
          hierarchyElement.classList.add("isChildrenCollapsed");
        }
        this.stopAjax(lowerLevelElement);
        animatedNodeElements = findAll(lowerLevelElement, ".node").filter(function(visibleNodeEl, index) {
          return this.isVisibleNode(index, visibleNodeEl) && !this.isCompactDescendant(index, visibleNodeEl);
        }, this);
        isVerticalDesc = lowerLevelElement.classList.contains("vertical");
        if (!isVerticalDesc) {
          animatedNodeElements.forEach(function(animatedNodeEl) {
            const animatedHierarchyElement = animatedNodeEl.closest(".hierarchy");
            if (animatedHierarchyElement) {
              animatedHierarchyElement.classList.add("isCollapsedDescendant");
            }
          });
        }
        if (lowerLevelElement.classList.contains("vertical") || lowerLevelElement.querySelector(".vertical")) {
          animatedNodeElements.forEach(function(animatedNodeEl) {
            findAll(animatedNodeEl, "." + this.options.icons.expanded).forEach(function(expandedIconEl) {
              expandedIconEl.classList.remove(this.options.icons.expanded);
              expandedIconEl.classList.add(this.options.icons.collapsed);
            }, this);
          }, this);
        }
        this.repaint(animatedNodeElements[0]);
        animatedNodeElements.forEach(function(animatedNodeEl) {
          animatedNodeEl.classList.add("sliding", "slide-up");
        });
        if (animatedNodeElements[0]) {
          waitForTransition(animatedNodeElements[0], function(event) {
            event.node = nodeElement;
            event.animatedNodes = animatedNodeElements;
            orgChart.hideChildrenEnd(event);
          });
        }
      },
      showChildren: function(nodeEl) {
        const nodeElement = renderedNode(this, nodeEl);
        if (this.graph && nodeElement) {
          setGraphCollapsed(this, nodeElement, false);
          return;
        }
        if (nodeElement?.classList.contains("compact")) {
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
        hierarchyElement = nodeElement.closest(".hierarchy");
        levelsElement = getChildNodesContainer(nodeElement);
        if (!levelsElement) {
          return;
        }
        this.tree?.recordCollapse(nodeElement, false);
        if (hierarchyElement) {
          hierarchyElement.classList.remove("isChildrenCollapsed");
        }
        levelsElement.classList.remove("hidden");
        isVerticalDesc = levelsElement.classList.contains("vertical");
        animatedNodeElements = isVerticalDesc ? findAll(levelsElement, ".node").filter(function(visibleNodeEl, index) {
          return this.isVisibleNode(index, visibleNodeEl);
        }, this) : this.getChildren(nodeElement).filter(function(visibleNodeEl, index) {
          return this.isVisibleNode(index, visibleNodeEl);
        }, this);
        if (!isVerticalDesc) {
          animatedNodeElements.forEach(function(animatedNodeEl) {
            const animatedHierarchyElement = animatedNodeEl.closest(".hierarchy");
            if (animatedHierarchyElement && !animatedNodeEl.matches(":only-child")) {
              animatedHierarchyElement.classList.add("isChildrenCollapsed");
            }
            if (animatedHierarchyElement) {
              animatedHierarchyElement.classList.remove("isCollapsedDescendant");
            }
          });
        }
        this.repaint(animatedNodeElements[0]);
        animatedNodeElements.forEach(function(animatedNodeEl) {
          animatedNodeEl.classList.add("sliding");
          animatedNodeEl.classList.remove("slide-up");
        });
        if (animatedNodeElements[0]) {
          waitForTransition(animatedNodeElements[0], function(event) {
            event.node = nodeElement;
            event.animatedNodes = animatedNodeElements;
            orgChart.showChildrenEnd(event);
          });
        }
      },
      hideSiblings: function(nodeEl, direction) {
        if (this.tree?.family && (typeof nodeEl !== "object" || this.options.toggleSiblingsResp)) {
          return toggleDomFamily(this, nodeEl, "siblings", true, direction);
        }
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
        chartElement = nodeElement.closest(".orgchart");
        nodeContainerElement = nodeElement.closest(".hierarchy");
        if (!nodeContainerElement) {
          return;
        }
        nodeContainerElement.classList.add("isSiblingsCollapsed");
        siblingContainerElements = nodeContainerElement.parentElement ? childrenOf(nodeContainerElement.parentElement).filter(function(childEl) {
          return childEl !== nodeContainerElement;
        }) : [];
        if (siblingContainerElements.some(function(siblingContainerEl) {
          return siblingContainerEl.querySelector(".spinner");
        })) {
          if (chartElement) {
            setState(chartElement, "inAjax", false);
          }
        }
        if (direction) {
          if (direction === "left") {
            let currentPreviousSiblingElement = nodeContainerElement.previousElementSibling;
            nodeContainerElement.classList.add("left-sibs");
            siblingContainerElements.forEach(function(siblingContainerEl) {
              if (siblingContainerEl.classList.contains("isSiblingsCollapsed")) {
                siblingContainerEl.classList.remove("isSiblingsCollapsed", "left-sibs");
              }
            });
            while (currentPreviousSiblingElement) {
              currentPreviousSiblingElement.classList.add("isCollapsedSibling", "isChildrenCollapsed");
              animatedNodeElements = animatedNodeElements.concat(
                findAll(currentPreviousSiblingElement, ".node").filter(function(visibleNodeEl, index) {
                  return this.isVisibleNode(index, visibleNodeEl);
                }, this)
              );
              currentPreviousSiblingElement = currentPreviousSiblingElement.previousElementSibling;
            }
            animatedNodeElements.forEach(function(animatedNodeEl) {
              animatedNodeEl.classList.add("sliding", "slide-right");
            });
          } else {
            let currentNextSiblingElement = nodeContainerElement.nextElementSibling;
            nodeContainerElement.classList.add("right-sibs");
            siblingContainerElements.forEach(function(siblingContainerEl) {
              if (siblingContainerEl.classList.contains("isSiblingsCollapsed")) {
                siblingContainerEl.classList.remove("isSiblingsCollapsed", "right-sibs");
              }
            });
            while (currentNextSiblingElement) {
              currentNextSiblingElement.classList.add("isCollapsedSibling", "isChildrenCollapsed");
              animatedNodeElements = animatedNodeElements.concat(
                findAll(currentNextSiblingElement, ".node").filter(function(visibleNodeEl, index) {
                  return this.isVisibleNode(index, visibleNodeEl);
                }, this)
              );
              currentNextSiblingElement = currentNextSiblingElement.nextElementSibling;
            }
            animatedNodeElements.forEach(function(animatedNodeEl) {
              animatedNodeEl.classList.add("sliding", "slide-left");
            });
          }
        } else {
          siblingContainerElements.forEach(function(siblingContainerEl) {
            const siblingAnimatedNodeElements = findAll(siblingContainerEl, ".node").filter(function(visibleNodeEl, index) {
              return this.isVisibleNode(index, visibleNodeEl);
            }, this);
            siblingContainerEl.classList.add("isCollapsedSibling", "isChildrenCollapsed");
            animatedNodeElements = animatedNodeElements.concat(siblingAnimatedNodeElements);
            siblingAnimatedNodeElements.forEach(function(animatedNodeEl) {
              animatedNodeEl.classList.add("sliding");
              if (siblingContainerEl.compareDocumentPosition(nodeContainerElement) & Node.DOCUMENT_POSITION_FOLLOWING) {
                animatedNodeEl.classList.add("slide-right");
              } else {
                animatedNodeEl.classList.add("slide-left");
              }
            });
          }, this);
        }
        const siblingNodeElements = this.getSiblings(nodeElement).filter(function(siblingNodeEl) {
          const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
          return siblingNodeEl.parentElement === nodeContainerElement && orgChart.getNodeState(siblingNodeEl).visible && (!direction || (direction === "left" ? isPrevious : !isPrevious));
        });
        siblingNodeElements.forEach(function(siblingNodeEl) {
          const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
          siblingNodeEl.classList.add("sliding", isPrevious ? "slide-right" : "slide-left");
        });
        animatedNodeElements = animatedNodeElements.concat(siblingNodeElements);
        if (animatedNodeElements[0]) {
          waitForTransition(animatedNodeElements[0], function(event) {
            event.node = nodeElement;
            event.nodeContainer = nodeContainerElement;
            event.direction = direction;
            event.animatedNodes = animatedNodeElements;
            event.siblingNodes = siblingNodeElements;
            orgChart.hideSiblingsEnd(event);
          });
        }
      },
      showSiblings: function(nodeEl, direction) {
        if (this.tree?.family && (typeof nodeEl !== "object" || this.options.toggleSiblingsResp)) {
          return toggleDomFamily(this, nodeEl, "siblings", false, direction);
        }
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
        nodeContainerElement = nodeElement.closest(".hierarchy");
        if (!nodeContainerElement) {
          return;
        }
        if (direction) {
          if (direction === "left") {
            let currentPreviousSiblingElement = nodeContainerElement.previousElementSibling;
            while (currentPreviousSiblingElement) {
              currentPreviousSiblingElement.classList.remove("hidden");
              siblingElements.push(currentPreviousSiblingElement);
              currentPreviousSiblingElement = currentPreviousSiblingElement.previousElementSibling;
            }
          } else {
            let currentNextSiblingElement = nodeContainerElement.nextElementSibling;
            while (currentNextSiblingElement) {
              currentNextSiblingElement.classList.remove("hidden");
              siblingElements.push(currentNextSiblingElement);
              currentNextSiblingElement = currentNextSiblingElement.nextElementSibling;
            }
          }
        } else {
          siblingElements = nodeContainerElement.parentElement ? childrenOf(nodeContainerElement.parentElement).filter(function(childEl) {
            return childEl !== nodeContainerElement;
          }) : [];
          siblingElements.forEach(function(siblingEl) {
            siblingEl.classList.remove("hidden");
          });
        }
        parentNodesContainerElement = nodeElement.closest(".nodes");
        upperLevelElement = parentNodesContainerElement ? parentNodesContainerElement.previousElementSibling : null;
        if (direction) {
          nodeContainerElement.classList.remove(direction + "-sibs");
          if (!Array.from(nodeContainerElement.classList).some(function(className) {
            return className.indexOf("-sibs") > -1;
          })) {
            nodeContainerElement.classList.remove("isSiblingsCollapsed");
          }
          siblingElements.forEach(function(siblingEl) {
            siblingEl.classList.remove("isCollapsedSibling", direction + "-sibs");
          });
        } else {
          nodeContainerElement.classList.remove("isSiblingsCollapsed");
          siblingElements.forEach(function(siblingEl) {
            siblingEl.classList.remove("isCollapsedSibling");
          });
        }
        if (!this.getNodeState(nodeElement, "parent").visible) {
          nodeContainerElement.classList.remove("isAncestorsCollapsed");
          if (isHtmlElement(upperLevelElement)) {
            upperLevelElement.classList.remove("hidden");
            this.repaint(upperLevelElement);
            upperLevelElement.classList.add("sliding");
            upperLevelElement.classList.remove("slide-down");
            waitForTransition(upperLevelElement, function(event) {
              event.animatedNode = upperLevelElement;
              orgChart.showRelatedParentEnd(event);
            });
          }
        }
        const siblingNodeElements = this.getSiblings(nodeElement).filter(function(siblingNodeEl) {
          const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
          return siblingNodeEl.parentElement === nodeContainerElement && (!direction || (direction === "left" ? isPrevious : !isPrevious));
        });
        siblingNodeElements.forEach(function(siblingNodeEl) {
          siblingNodeEl.classList.remove("hidden");
        });
        visibleNodeElements = siblingElements.flatMap(function(siblingEl) {
          return findAll(siblingEl, ".node");
        }, this).filter(function(visibleNodeEl, index) {
          return this.isVisibleNode(index, visibleNodeEl);
        }, this).concat(siblingNodeElements);
        this.repaint(visibleNodeElements[0]);
        visibleNodeElements.forEach(function(visibleNodeEl) {
          visibleNodeEl.classList.add("sliding");
          visibleNodeEl.classList.remove("slide-left", "slide-right");
        });
        if (visibleNodeElements[0]) {
          waitForTransition(visibleNodeElements[0], function(event) {
            event.node = nodeElement;
            event.visibleNodes = visibleNodeElements;
            orgChart.showSiblingsEnd(event);
          });
        }
      }
    };
  }
});

// src/services/Minimap.ts
function isTransparentColor(colorValue) {
  const normalizedColor = (colorValue || "").replace(/\s+/g, "").toLowerCase();
  return !normalizedColor || normalizedColor === "transparent" || normalizedColor === "rgba(0,0,0,0)" || normalizedColor === "hsla(0,0%,0%,0)";
}
function toReadableMinimapColor(colorValue) {
  const rgbaMatch = /^rgba?\(([^)]+)\)$/i.exec((colorValue || "").trim());
  const darkenFactor = 0.68;
  let channelValues;
  if (!rgbaMatch) {
    return colorValue;
  }
  channelValues = rgbaMatch[1].split(",").slice(0, 3).map(function(value) {
    return clampValue(Math.round(parseFloat(value.trim()) * darkenFactor), 0, 255);
  });
  if (channelValues.some(function(value) {
    return Number.isNaN(value);
  })) {
    return colorValue;
  }
  return "rgb(" + channelValues.join(", ") + ")";
}
function getMinimapNodeColor(nodeElement) {
  const fallbackColor = "rgba(217, 83, 79, 0.8)";
  const titleElement = nodeElement ? nodeElement.querySelector(".title") : null;
  const primaryColor = titleElement ? getWindow().getComputedStyle(titleElement).backgroundColor : "";
  if (!isTransparentColor(primaryColor)) {
    return toReadableMinimapColor(primaryColor);
  }
  const secondaryColorCandidates = [
    nodeElement,
    titleElement,
    nodeElement ? nodeElement.querySelector(".content") : null
  ].flatMap(function(element) {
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
  return toReadableMinimapColor(!isTransparentColor(primaryColor) && primaryColor || secondaryColorCandidates.find(function(color) {
    return !isTransparentColor(color);
  }) || fallbackColor);
}
function renderMinimapNodes(chartElement, minimapContentElement, chartRect, chartScale) {
  const fragment = getDocument().createDocumentFragment();
  const visibilityCache = /* @__PURE__ */ new WeakMap();
  findAll(chartElement, ".node").filter(function(nodeElement) {
    return isVisibleElement(nodeElement, visibilityCache);
  }).forEach(function(nodeElement) {
    const nodeRect = nodeElement.getBoundingClientRect();
    const minimapNodeElement = getDocument().createElement("div");
    const nodeTop = (nodeRect.top - chartRect.top) / chartScale;
    const card = overviewCard(
      Math.max((nodeRect.left - chartRect.left) / chartScale, 0),
      Math.max(nodeTop + (nodeRect.height / chartScale - MINIMAP_NODE_HEIGHT) / 2, 0),
      Math.max(nodeRect.width / chartScale, 6),
      MINIMAP_NODE_HEIGHT,
      getMinimapNodeColor(nodeElement)
    );
    minimapNodeElement.className = "orgchart-minimap-node";
    Object.assign(minimapNodeElement.style, {
      left: `${card.x}px`,
      top: `${card.y}px`,
      width: `${card.width}px`,
      height: `${card.height}px`,
      backgroundColor: card.color
    });
    fragment.appendChild(minimapNodeElement);
  });
  minimapContentElement.innerHTML = "";
  minimapContentElement.appendChild(fragment);
}
var MINIMAP_NODE_HEIGHT, minimapMethods;
var init_Minimap = __esm({
  "src/services/Minimap.ts"() {
    "use strict";
    init_Elements();
    init_Viewport();
    init_CanvasView();
    init_Drawing();
    MINIMAP_NODE_HEIGHT = 18;
    minimapMethods = {
      attachMinimap: function() {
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
        if (!getWindow().getComputedStyle(chartContainerElement).position || getWindow().getComputedStyle(chartContainerElement).position === "static") {
          setState(chartContainerElement, "minimapOriginalPosition", chartContainerElement.style.position || "");
          setState(chartContainerElement, "minimapManagedPosition", true);
          chartContainerElement.style.position = "relative";
        }
        minimapElement = getDocument().createElement("div");
        minimapElement.className = "orgchart-minimap";
        minimapStageElement = getDocument().createElement("div");
        minimapStageElement.className = "orgchart-minimap-stage";
        minimapContentElement = getDocument().createElement("div");
        minimapContentElement.className = "orgchart-minimap-content";
        minimapViewportElement = getDocument().createElement("div");
        minimapViewportElement.className = "orgchart-minimap-viewport";
        minimapStageElement.appendChild(minimapContentElement);
        minimapStageElement.appendChild(minimapViewportElement);
        minimapElement.appendChild(minimapStageElement);
        chartContainerElement.appendChild(minimapElement);
        minimapWheelBoundHandler = function(event) {
          orgChart.minimapWheelHandler(event);
        };
        minimapPointerDownBoundHandler = function(event) {
          orgChart.minimapStartHandler(event);
        };
        minimapViewportChangeBoundHandler = function() {
          orgChart.scheduleMinimapUpdate();
        };
        minimapElement.addEventListener("wheel", minimapWheelBoundHandler, { passive: false });
        minimapViewportElement.addEventListener("mousedown", minimapPointerDownBoundHandler);
        chartContainerElement.addEventListener("scroll", minimapViewportChangeBoundHandler);
        getWindow().addEventListener("resize", minimapViewportChangeBoundHandler);
        minimapMutationObserver = this.rendererView?.browser.observeOverview(() => orgChart.scheduleMinimapUpdate(true));
        if (typeof getWindow().ResizeObserver !== "undefined") {
          minimapResizeObserver = new (getWindow()).ResizeObserver(function() {
            orgChart.scheduleMinimapUpdate(true);
          });
          minimapResizeObserver.observe(chartContainerElement);
          minimapResizeObserver.observe(chartElement);
        }
        setState(chartElement, "minimapElement", minimapElement);
        setState(chartElement, "minimapStageElement", minimapStageElement);
        setState(chartElement, "minimapContentElement", minimapContentElement);
        setState(chartElement, "minimapViewportElement", minimapViewportElement);
        setState(chartElement, "minimapWheelBoundHandler", minimapWheelBoundHandler);
        setState(chartElement, "minimapPointerDownBoundHandler", minimapPointerDownBoundHandler);
        setState(chartElement, "minimapViewportChangeBoundHandler", minimapViewportChangeBoundHandler);
        setState(chartElement, "minimapMutationObserver", minimapMutationObserver || null);
        setState(chartElement, "minimapResizeObserver", minimapResizeObserver || null);
        this.updateMinimap(true);
      },
      detachMinimap: function() {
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
          const frame = getState(chartElement, "minimapFrame");
          if (frame !== null && frame !== void 0) {
            if (getWindow().cancelAnimationFrame) {
              getWindow().cancelAnimationFrame(frame);
            } else {
              getWindow().clearTimeout(frame);
            }
            setState(chartElement, "minimapFrame", null);
          }
          minimapElement = getState(chartElement, "minimapElement");
          minimapViewportElement = getState(chartElement, "minimapViewportElement");
          minimapWheelBoundHandler = getState(chartElement, "minimapWheelBoundHandler");
          minimapPointerDownBoundHandler = getState(chartElement, "minimapPointerDownBoundHandler");
          minimapMoveBoundHandler = getState(chartElement, "minimapMoveBoundHandler");
          minimapEndBoundHandler = getState(chartElement, "minimapEndBoundHandler");
          minimapMutationObserver = getState(chartElement, "minimapMutationObserver");
          minimapViewportChangeBoundHandler = getState(chartElement, "minimapViewportChangeBoundHandler");
          minimapResizeObserver = getState(chartElement, "minimapResizeObserver");
          if (minimapElement && minimapWheelBoundHandler) {
            minimapElement.removeEventListener("wheel", minimapWheelBoundHandler);
          }
          if (minimapViewportElement && minimapPointerDownBoundHandler) {
            minimapViewportElement.removeEventListener("mousedown", minimapPointerDownBoundHandler);
          }
          if (minimapMoveBoundHandler) {
            getDocument().removeEventListener("mousemove", minimapMoveBoundHandler);
          }
          if (minimapEndBoundHandler) {
            getDocument().removeEventListener("mouseup", minimapEndBoundHandler);
          }
          if (minimapMutationObserver) {
            minimapMutationObserver.disconnect();
          }
          if (minimapViewportChangeBoundHandler) {
            chartContainerElement?.removeEventListener("scroll", minimapViewportChangeBoundHandler);
            getWindow().removeEventListener("resize", minimapViewportChangeBoundHandler);
          }
          if (minimapResizeObserver) {
            minimapResizeObserver.disconnect();
          }
          if (minimapElement && minimapElement.parentElement) {
            minimapElement.remove();
          }
          [
            "minimapElement",
            "minimapStageElement",
            "minimapContentElement",
            "minimapViewportElement",
            "minimapWheelBoundHandler",
            "minimapPointerDownBoundHandler",
            "minimapMoveBoundHandler",
            "minimapEndBoundHandler",
            "minimapMutationObserver",
            "minimapViewportChangeBoundHandler",
            "minimapResizeObserver",
            "minimapDragState",
            "minimapScale",
            "minimapOffsetX",
            "minimapOffsetY",
            "minimapContentWidth",
            "minimapContentHeight"
          ].forEach(function(key) {
            setState(chartElement, key, null);
          });
        }
        if (chartContainerElement && getState(chartContainerElement, "minimapManagedPosition")) {
          chartContainerElement.style.position = getState(chartContainerElement, "minimapOriginalPosition") || "";
          setState(chartContainerElement, "minimapManagedPosition", null);
          setState(chartContainerElement, "minimapOriginalPosition", null);
        }
      },
      minimapWheelHandler: function(event) {
        const chartContainerElement = this.chartContainer;
        if (!this.chart || !chartContainerElement) {
          return;
        }
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        if (typeof event.stopPropagation === "function") {
          event.stopPropagation();
        }
        this.setChartScale(this.chart, wheelScale(event), {
          x: chartContainerElement.getBoundingClientRect().left + chartContainerElement.clientWidth / 2,
          y: chartContainerElement.getBoundingClientRect().top + chartContainerElement.clientHeight / 2
        });
      },
      minimapStartHandler: function(event) {
        const chartElement = this.chart;
        const minimapViewportElement = chartElement ? getState(chartElement, "minimapViewportElement") : null;
        const minimapMoveBoundHandler = this.minimapMoveHandler.bind(this);
        const minimapEndBoundHandler = this.minimapEndHandler.bind(this);
        const viewportRect = minimapViewportElement ? minimapViewportElement.getBoundingClientRect() : null;
        if (!chartElement || !minimapViewportElement || !viewportRect) {
          return;
        }
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        setState(chartElement, "minimapDragState", {
          startClientX: event.clientX,
          startClientY: event.clientY,
          startLeft: viewportRect.left,
          startTop: viewportRect.top,
          viewportWidth: viewportRect.width,
          viewportHeight: viewportRect.height
        });
        setState(chartElement, "minimapMoveBoundHandler", minimapMoveBoundHandler);
        setState(chartElement, "minimapEndBoundHandler", minimapEndBoundHandler);
        getDocument().addEventListener("mousemove", minimapMoveBoundHandler);
        getDocument().addEventListener("mouseup", minimapEndBoundHandler);
      },
      minimapMoveHandler: function(event) {
        const chartElement = this.chart;
        const dragState = chartElement ? getState(chartElement, "minimapDragState") : null;
        const minimapStageElement = chartElement ? getState(chartElement, "minimapStageElement") : null;
        let stageRect;
        if (!chartElement || !dragState || !minimapStageElement) {
          return;
        }
        stageRect = minimapStageElement.getBoundingClientRect();
        this.moveChartFromMinimap(
          dragState.startLeft + (event.clientX - dragState.startClientX) - stageRect.left,
          dragState.startTop + (event.clientY - dragState.startClientY) - stageRect.top,
          dragState.viewportWidth,
          dragState.viewportHeight
        );
      },
      minimapEndHandler: function() {
        const chartElement = this.chart;
        if (!chartElement) return;
        const minimapMoveBoundHandler = chartElement ? getState(chartElement, "minimapMoveBoundHandler") : null;
        const minimapEndBoundHandler = chartElement ? getState(chartElement, "minimapEndBoundHandler") : null;
        if (minimapMoveBoundHandler) {
          getDocument().removeEventListener("mousemove", minimapMoveBoundHandler);
          setState(chartElement, "minimapMoveBoundHandler", null);
        }
        if (minimapEndBoundHandler) {
          getDocument().removeEventListener("mouseup", minimapEndBoundHandler);
          setState(chartElement, "minimapEndBoundHandler", null);
        }
        if (chartElement) {
          setState(chartElement, "minimapDragState", null);
        }
      },
      moveChartFromMinimap: function(stageLeft, stageTop, viewportWidth, viewportHeight) {
        const chartElement = this.chart;
        const chartContainerElement = this.chartContainer;
        const minimapStageElement = chartElement ? getState(chartElement, "minimapStageElement") : null;
        const minimapScale = chartElement ? getState(chartElement, "minimapScale") : null;
        const minimapOffsetX = chartElement ? getState(chartElement, "minimapOffsetX") : 0;
        const minimapOffsetY = chartElement ? getState(chartElement, "minimapOffsetY") : 0;
        if (!chartElement || !chartContainerElement || !minimapStageElement || !minimapScale) return;
        this.rendererView?.moveFromMinimap(
          stageLeft - minimapOffsetX,
          stageTop - minimapOffsetY,
          minimapScale,
          viewportWidth,
          viewportHeight
        );
      },
      scheduleMinimapUpdate: function(forceRefresh) {
        const chart = this.chart;
        if (!chart || !this.options.minimap || !getState(chart, "minimapElement")) {
          return;
        }
        setState(chart, "minimapNeedsRefresh", !!forceRefresh || !!getState(chart, "minimapNeedsRefresh"));
        if (getState(chart, "minimapFrame") !== null && getState(chart, "minimapFrame") !== void 0) {
          return;
        }
        const schedule = getWindow().requestAnimationFrame ? getWindow().requestAnimationFrame.bind(getWindow()) : function(callback) {
          return getWindow().setTimeout(callback, 0);
        };
        setState(chart, "minimapFrame", schedule(function() {
          setState(chart, "minimapFrame", null);
          const refresh = getState(chart, "minimapNeedsRefresh");
          setState(chart, "minimapNeedsRefresh", false);
          if (this.chart === chart && this.options.minimap) {
            this.updateMinimap(refresh);
          }
        }.bind(this)));
      },
      updateMinimap: function(forceRefresh) {
        const chartElement = this.chart;
        const chartContainerElement = this.chartContainer;
        if (!this.options || !this.options.minimap || !chartElement || !chartContainerElement || !getState(chartElement, "minimapElement")) {
          return;
        }
        const minimapStageElement = chartElement ? getState(chartElement, "minimapStageElement") : null;
        const minimapContentElement = chartElement ? getState(chartElement, "minimapContentElement") : null;
        const minimapViewportElement = chartElement ? getState(chartElement, "minimapViewportElement") : null;
        const renderer = this.rendererView;
        if (!renderer || !minimapStageElement || !minimapContentElement || !minimapViewportElement) return;
        const bounds = renderer.minimapBounds();
        const { width: contentWidth, height: contentHeight } = bounds;
        const stageWidth = minimapStageElement.clientWidth || 180;
        const stageHeight = minimapStageElement.clientHeight || 120;
        const minimapScale = Math.min(stageWidth / Math.max(contentWidth, 1), stageHeight / Math.max(contentHeight, 1));
        const minimapOffsetX = (stageWidth - contentWidth * minimapScale) / 2;
        const minimapOffsetY = (stageHeight - contentHeight * minimapScale) / 2;
        if (forceRefresh || !minimapContentElement.firstElementChild) {
          renderer.browser.renderOverview(minimapContentElement, minimapScale);
        }
        const minimapElement = getState(chartElement, "minimapElement");
        minimapElement.style.transform = "translate(" + chartContainerElement.scrollLeft + "px, " + chartContainerElement.scrollTop + "px)";
        const contentScale = renderer.overviewScale(minimapScale);
        minimapContentElement.style.width = contentWidth * contentScale + "px";
        minimapContentElement.style.height = contentHeight * contentScale + "px";
        minimapContentElement.style.transformOrigin = "0 0";
        minimapContentElement.style.transform = "translate(" + minimapOffsetX + "px, " + minimapOffsetY + "px) scale(" + minimapScale / contentScale + ")";
        const { left: viewportLeft, top: viewportTop, width: viewportWidth, height: viewportHeight } = renderer.minimapViewport(bounds, minimapScale);
        minimapViewportElement.style.width = viewportWidth + "px";
        minimapViewportElement.style.height = viewportHeight + "px";
        minimapViewportElement.style.transform = "translate(" + (minimapOffsetX + viewportLeft) + "px, " + (minimapOffsetY + viewportTop) + "px)";
        setState(chartElement, "minimapScale", minimapScale);
        setState(chartElement, "minimapOffsetX", minimapOffsetX);
        setState(chartElement, "minimapOffsetY", minimapOffsetY);
        setState(chartElement, "minimapContentWidth", contentWidth);
        setState(chartElement, "minimapContentHeight", contentHeight);
      }
      //
    };
  }
});

// src/renderers/DOMRenderer.ts
function captureDomViewport(chart, container) {
  const model = chart.tree;
  if (!chart.chart || !model && !chart.graph) return;
  const selected = chart.interaction.selected && chart.nodeIndex.get(chart.interaction.selected);
  const visibility = treeVisibility();
  if (model?.groupsView && model.family) {
    let copyHidden2 = function(groups) {
      for (const group of groups) for (const member of group) {
        if (current.hiddenPeers.has(member)) visibility.hiddenPeers.add(member);
        if (member.children?.length && isFamilySource(member.children)) copyHidden2(member.children);
      }
    };
    var copyHidden = copyHidden2;
    const current = model.groupsView.visibility;
    visibility.path.push(...current.path);
    copyHidden2(model.family);
  }
  for (const el of !model || model.family ? [] : findAll(chart.chart, ".hierarchy.isCollapsedSibling > .node")) {
    const parent = chart.getParent(el);
    if (!parent) continue;
    visibility.hiddenPeers.add(getState(el, "sourceData"));
    visibility.filtered.add(getState(parent, "sourceData"));
  }
  const isolated = !model || model.family ? [] : findAll(chart.chart, ".hierarchy.isAncestorsCollapsed > .node").filter((el) => !el.closest(".isCollapsedSibling") && chart.getParent(el));
  const root = chart.graph?.order[0]?.data ?? model?.groupsView?.top() ?? model?.root();
  const top = isolated[isolated.length - 1] ?? (root && chart.nodeIndex.get(root));
  if (model && isolated.length) {
    visibility.path.push(model.root(), ...isolated.map((el) => getState(el, "sourceData")));
  }
  const anchor = selected && chart.getNodeState(selected).visible && !selected.closest(".isCollapsedSibling, .slide-down") ? selected : top;
  if (!anchor) return;
  const rect = cardRect(anchor);
  return {
    visibility,
    scale: getChartTransform(chart.chart).scale,
    x: rect.left + rect.width / 2 - container.left,
    y: rect.top + rect.height / 2 - container.top,
    selected: chart.interaction.selected,
    anchorSelection: anchor === selected
  };
}
function restoreDomViewport(chart, state) {
  const model = chart.tree;
  if (!chart.chart || !chart.chartContainer || !model && !chart.graph) return;
  const { path, filtered, hiddenPeers } = state.visibility;
  applyFamilyVisibility(chart);
  for (const parent of filtered) {
    const peers = childrenOfNode(parent);
    const first = peers.findIndex((peer) => !hiddenPeers.has(peer));
    let last = peers.length - 1;
    while (last >= 0 && hiddenPeers.has(peers[last])) last--;
    peers.forEach((peer, i) => {
      const group = chart.nodeIndex.get(peer)?.closest(".hierarchy");
      if (!group) return;
      if (hiddenPeers.has(peer)) group.classList.add("hidden", "isCollapsedSibling");
      else {
        if (i === first && i > 0) group.classList.add("isSiblingsCollapsed", "left-sibs");
        if (i === last && i < peers.length - 1) group.classList.add("isSiblingsCollapsed", "right-sibs");
      }
    });
  }
  for (let i = 1; model && !model.family && i < path.length; i++) {
    chart.nodeIndex.get(path[i - 1])?.classList.add("hidden", "slide-down");
    chart.nodeIndex.get(path[i])?.closest(".hierarchy")?.classList.add("isAncestorsCollapsed");
  }
  const selected = state.selected && chart.nodeIndex.get(state.selected);
  if (selected) chart.rendererView?.projectSelection();
  const root = chart.graph?.order[0]?.data ?? model?.groupsView?.top() ?? path[path.length - 1] ?? model?.root();
  const anchor = state.anchorSelection && selected ? selected : root && chart.nodeIndex.get(root);
  if (!anchor) return;
  const transform = getChartTransform(chart.chart);
  applyChartTransform(chart.chart, transform, state.scale, 0, 0);
  const rect = cardRect(anchor);
  const container = chart.chartContainer.getBoundingClientRect();
  applyChartTransform(
    chart.chart,
    transform,
    state.scale,
    container.left + state.x - rect.left - rect.width / 2,
    container.top + state.y - rect.top - rect.height / 2
  );
}
function domExportSize(sourceChartElement, options) {
  const horizontal = options.direction === "l2r" || options.direction === "r2l";
  const width = horizontal ? sourceChartElement.clientHeight : sourceChartElement.clientWidth;
  const height = horizontal ? sourceChartElement.clientWidth : sourceChartElement.clientHeight;
  return { width, height };
}
async function domSnapshot(sourceChartElement, options, exportToken, region) {
  const { width, height } = region ?? domExportSize(sourceChartElement, options);
  const requestedScale = options.exportScale;
  const exportScale = boundedExportScale(width, height, requestedScale);
  const renderer = htmlRenderer();
  if (typeof renderer !== "function") {
    throw new Error("Chart export requires html2canvas");
  }
  const canvas2 = await renderer(sourceChartElement, {
    ...region,
    width,
    height,
    scale: exportScale,
    useCORS: true,
    onclone(cloneDoc) {
      const cloned = cloneDoc.querySelector('[data-orgchart-export="' + exportToken + '"]');
      const container = cloned ? cloned.parentElement : cloneDoc.querySelector(".canvasContainer");
      if (!container) return;
      container.style.overflow = "visible";
      const visible = cloned ?? findAll(container, ".orgchart").find((el) => !el.classList.contains("hidden"));
      if (visible) visible.style.transform = "";
    }
  });
  return { canvas: canvas2, scale: exportScale };
}
function domRenderer(chart, view) {
  const stopSelection = observeLegacySelection(chart, view);
  function refreshMarks2(reflow) {
    for (const node of findAll(view, ".node[id]")) markCard(chart, node, node.id);
    const included = chart.interaction.included;
    if (reflow) for (const edge of findAll(view, ".graph-lines path[data-from][data-to]")) {
      edge.classList.toggle("oc-filtered", !!included && (!included.has(edge.dataset.from) || !included.has(edge.dataset.to)));
    }
    chart.scheduleMinimapUpdate(true);
  }
  return {
    nodes: domNodes,
    browser: {
      cardForId: (id) => renderedNode(chart, id),
      requireElements() {
      },
      snapshot: (token, region) => domSnapshot(view, chart.options, token, region),
      bindClipboardPointer: () => bindCardSelection(chart, view),
      syncAccessibility: () => refreshMarks2(true),
      captureMenu: false,
      menuTarget: (_, target) => contextTarget(chart, target),
      observeOverview(refresh) {
        if (typeof getWindow().MutationObserver === "undefined") return;
        const controls = ".edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol";
        const layoutClasses = (value) => (value || "").split(/\s+/).filter((name) => name && !["controls-active", "focused", "allowedDrop", "currentDropTarget"].includes(name)).sort().join(" ");
        const observer = new (getWindow()).MutationObserver((mutations) => {
          if (mutations.some((mutation) => {
            if (mutation.type === "childList") return [...mutation.addedNodes, ...mutation.removedNodes].some((node) => !isElementNode(node) || !node.matches(controls));
            return isElementNode(mutation.target) && !mutation.target.matches(controls) && layoutClasses(mutation.oldValue) !== layoutClasses(mutation.target.getAttribute("class"));
          })) refresh();
        });
        observer.observe(view, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["class"] });
        return observer;
      },
      renderOverview(content) {
        renderMinimapNodes(view, content, view.getBoundingClientRect(), getChartTransform(view).scale || 1);
      },
      hitId(event) {
        const node = isElementNode(event.target) && event.target.closest(".node[id]");
        const id = node ? getState(node, "sourceData")[chart.options.nodeId] : void 0;
        return typeof id === "string" || typeof id === "number" ? id : void 0;
      },
      inside(rect) {
        const ids = [];
        for (const el of findAll(view, ".node[id]")) {
          const r = cardRect(el);
          const id = getState(el, "sourceData")[chart.options.nodeId];
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          if (r.width && r.height && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom && (typeof id === "string" || typeof id === "number")) ids.push(id);
        }
        return ids;
      }
    },
    refreshMarks: refreshMarks2,
    stageMutation(change) {
      if (change.kind === "fields") return prepareDomCard(chart, change.id, change.draft, change.patch);
      if (change.kind === "move") return projectMove(chart, change.node, change.target, change.position);
      if (change.kind === "structure") {
        const card = chart.nodeIndex.get(change.target);
        if (!card) throw new Error("Missing structural edit target");
        projectStructure(chart, card, change.action, change.inserted, change.position);
      }
      return;
    },
    applyChanges({ source, changes }) {
      if (changes.some((change) => change.kind === "replace" || source !== "edit" && !change.fields)) {
        if (chart.graph) {
          chart.graph.dispose?.();
          view.querySelectorAll(":scope > .graph-stage, :scope > .graph-legend").forEach((layer) => layer.remove());
          chart.nodeIndex = /* @__PURE__ */ new WeakMap();
          renderGraph(chart, view, chart.graph);
          this.syncTextLayer();
        } else rebuildFromData(chart);
        if (chart.interaction.selected) this.projectSelection();
        return;
      }
      if (chart.graph && changes.some((change) => change.fields)) chart.graph.refresh?.();
    },
    exportSize: () => domExportSize(view, chart.options),
    vector() {
      const options = chart.options;
      const size = domExportSize(view, options);
      const bounds = view.getBoundingClientRect();
      const scale = getChartTransform(view).scale;
      const output = vectorChart(view.ownerDocument, size, options.connectorStyle);
      const points = /* @__PURE__ */ new Map();
      for (const el of findAll(view, ".node")) {
        if (!isVisibleElement(el) || el.classList.contains("oc-filtered")) continue;
        const data = getState(el, "sourceData");
        if (!data) continue;
        const r = cardRect(el);
        const width = r.width / scale, height = r.height / scale;
        const x = (r.left - bounds.left) / scale, y = (r.top - bounds.top) / scale;
        points.set(el, { x: x + width / 2, y: y + height / 2 });
        output.card({ x, y, width, height }, describeCard(data, options));
      }
      if (chart.graph) {
        streamGraphStrokes(chart.graph, chart.interaction.included, (stroke) => output.path(stroke.path, stroke.dash));
      } else for (const [node, p] of points) {
        const parent = chart.getParent(node);
        const a = parent && points.get(parent);
        if (a) {
          const horizontal = options.direction === "l2r" || options.direction === "r2l";
          const pen = output.pen((x, y) => horizontal ? { x: y, y: x } : { x, y });
          const y1 = horizontal ? a.x : a.y, y2 = horizontal ? p.x : p.y;
          drawEdge(pen, {
            kind: "edge",
            style: options.connectorStyle,
            x1: horizontal ? a.y : a.x,
            x2: horizontal ? p.y : p.x,
            y1,
            y2,
            split: (y1 + y2) / 2
          });
          pen.stroke();
        }
      }
      for (const note of chart.getTextBoxes()) output.card(note, { title: note.text });
      return output.serialize();
    },
    graphRect(vertex) {
      const card = chart.nodeIndex.get(vertex.data);
      if (!card || card.classList.contains("hidden")) return;
      return [card.offsetLeft, card.offsetTop, card.offsetLeft + card.offsetWidth, card.offsetTop + card.offsetHeight];
    },
    projectGraphSelection(before) {
      const nodes = chart.interaction.graphNodes;
      for (const data of /* @__PURE__ */ new Set([...before, ...nodes])) {
        const card = chart.nodeIndex.get(data);
        if (!card) continue;
        card.classList.toggle("selected", nodes.has(data));
        markCard(chart, card, card.id);
      }
    },
    clipboardIds(explicit) {
      if (explicit) return explicit;
      return graphSelection(chart, view).filter((item) => item.matches(".node")).map((item) => item.id);
    },
    syncTextLayer() {
      if (!chart.textLayer) return;
      for (const key of ["transform", "transform-origin", "z-index", "width", "height"]) chart.textLayer.style.removeProperty(key);
    },
    minimapBounds() {
      const { scale } = getChartTransform(view);
      const rect = view.getBoundingClientRect();
      return {
        scale,
        left: rect.left,
        top: rect.top,
        width: scale && rect.width ? rect.width / scale : view.scrollWidth || view.offsetWidth || 1,
        height: scale && rect.height ? rect.height / scale : view.scrollHeight || view.offsetHeight || 1
      };
    },
    overviewScale: () => 1,
    minimapViewport(bounds, scale) {
      const rect = chart.chartContainer.getBoundingClientRect();
      return {
        left: clampValue((rect.left - bounds.left) / bounds.scale, 0, bounds.width) * scale,
        top: clampValue((rect.top - bounds.top) / bounds.scale, 0, bounds.height) * scale,
        width: Math.max(Math.min(bounds.width, rect.width / bounds.scale) * scale, 12),
        height: Math.max(Math.min(bounds.height, rect.height / bounds.scale) * scale, 12)
      };
    },
    moveFromMinimap(left, top, scale, width, height) {
      const container = chart.chartContainer.getBoundingClientRect();
      const transform = getChartTransform(view);
      const x = clampValue(left / scale, 0, Math.max(getState(view, "minimapContentWidth") - width / scale, 0));
      const y = clampValue(top / scale, 0, Math.max(getState(view, "minimapContentHeight") - height / scale, 0));
      applyChartTransform(view, transform, transform.scale, transform.translateX, transform.translateY);
      const rect = view.getBoundingClientRect();
      applyChartTransform(
        view,
        transform,
        transform.scale,
        transform.translateX + container.left - x * transform.scale - rect.left,
        transform.translateY + container.top - y * transform.scale - rect.top
      );
      chart.scheduleMinimapUpdate();
    },
    panBy(dx, dy) {
      const transform = getChartTransform(view);
      applyChartTransform(view, transform, transform.scale, transform.translateX + dx, transform.translateY + dy);
      chart.scheduleMinimapUpdate();
    },
    centerNode(data, _path, duration = 0) {
      const node = chart.nodeIndex.get(data);
      const container = chart.chartContainer;
      if (!container || !node || !view.contains(node) || !isVisibleElement(node)) return false;
      const rect = cardRect(node);
      if (!rect.width || !rect.height) return false;
      const bounds = container.getBoundingClientRect();
      const transform = getChartTransform(view);
      const dx = bounds.left + (bounds.width - rect.width) / 2 - rect.left;
      const dy = bounds.top + (bounds.height - rect.height) / 2 - rect.top;
      chart.interaction.stopAnimation = animateChart(view, duration, (t) => {
        applyChartTransform(view, transform, transform.scale, transform.translateX + dx * t, transform.translateY + dy * t);
        chart.scheduleMinimapUpdate();
      });
      return true;
    },
    projectSelection(previous) {
      const data = chart.interaction.selected;
      const node = data && chart.nodeIndex.get(data);
      if (data && !node) throw new Error("Selected node is not mounted");
      const old = previous && chart.nodeIndex.get(previous);
      for (const card of findAll(view, ".node.focused")) card.classList.remove("focused");
      if (old) markCard(chart, old, old.id);
      node?.classList.add("focused");
      if (node) markCard(chart, node, node.id);
      chart.graph?.highlight?.(node ? chart.graph.byId.get(node.id) : void 0);
    },
    capture: () => captureDomViewport(chart, chart.chartContainer.getBoundingClientRect()),
    setScale: (factor, anchor) => scaleDomChart(chart, view, factor, anchor),
    reset(fit) {
      const container = chart.chartContainer;
      if (!container) throw new Error("resetView requires a chart container");
      const transform = getChartTransform(view);
      const { zoomoutLimit, zoominLimit } = chart.options;
      const bounds = view.getBoundingClientRect();
      const scale = clampValue(fit && bounds.width && bounds.height ? transform.scale * Math.min(
        (container.clientWidth - 40) / bounds.width,
        (container.clientHeight - 40) / bounds.height
      ) : 1, zoomoutLimit, zoominLimit);
      applyChartTransform(view, transform, scale, 0, 0);
      const rect = container.getBoundingClientRect();
      const box = view.getBoundingClientRect();
      const root = chart.tree && chart.nodeIndex.get(chart.tree.root());
      const anchor = !fit && root && !root.closest(".hidden") ? root.getBoundingClientRect() : box;
      const direction = chart.options.direction;
      const horizontal = direction === "l2r" || direction === "r2l";
      const dx = fit || !horizontal ? rect.left + rect.width / 2 - anchor.left - anchor.width / 2 : direction === "l2r" ? rect.left + container.clientLeft - box.left : rect.right - container.clientLeft - box.right;
      const dy = fit || horizontal ? rect.top + rect.height / 2 - anchor.top - anchor.height / 2 : direction === "b2t" ? rect.bottom - container.clientTop - box.bottom : rect.top + container.clientTop - box.top;
      applyChartTransform(view, transform, scale, dx, dy);
      chart.scheduleMinimapUpdate();
    },
    configure(options, changes) {
      if (Object.prototype.hasOwnProperty.call(changes, "pan")) {
        if (options.pan) chart.bindPan();
        else {
          chart.panEndHandler({ chart: view });
          chart.unbindPan();
        }
      }
      if (Object.prototype.hasOwnProperty.call(changes, "zoom")) {
        if (options.zoom) chart.bindZoom();
        else chart.unbindZoom();
      }
      if ("zoominLimit" in changes || "zoomoutLimit" in changes) scaleDomChart(chart, view, 1);
    },
    destroy() {
      stopSelection?.();
      chart.panEndHandler({ chart: view });
      chart.unbindPan();
      chart.unbindZoom();
      chart.destroyDragImage();
    }
  };
}
var init_DOMRenderer = __esm({
  "src/renderers/DOMRenderer.ts"() {
    "use strict";
    init_DOMRebuild();
    init_DOMGraph();
    init_DOMFamily();
    init_Elements();
    init_Navigation();
    init_Clipboard();
    init_SelectionProjection();
    init_ContextMenu();
    init_Viewport();
    init_Drawing();
    init_TreeData();
    init_CanvasExport();
    init_CanvasView();
    init_ChartNavigation();
    init_DOMNodes();
    init_DOMViewport();
    init_Minimap();
    init_Dependencies();
  }
});

// src/renderers/RendererFactory.ts
function nodeOperations(chart) {
  return chart.rendererView ? chart.rendererView.nodes : domNodes;
}
function rendererFactory(name) {
  if (!Object.prototype.hasOwnProperty.call(hosts, name)) throw new RangeError("renderer must be dom or canvas");
  return hosts[name];
}
var dom, canvas, hosts;
var init_RendererFactory = __esm({
  "src/renderers/RendererFactory.ts"() {
    "use strict";
    init_Elements();
    init_NodeRef();
    init_Options();
    init_TreeAdapter();
    init_TreeData();
    init_CanvasMount();
    init_DOMRenderer();
    init_DOMGraph();
    init_DOMNodes();
    dom = {
      normalize: (_, options) => normalizeDatasource(options.data, options.nodeId),
      prepare(chart, { options, normalizedData, graph, states, viewport }) {
        const reuse = chart.options?.renderer === "dom" && normalizedData === chart.datasource;
        const data = graph?.data ?? (reuse ? normalizedData : cloneDatasource(normalizedData, states, viewport));
        return {
          data,
          borrowed: false,
          mount(chartElement) {
            const chartContainerElement = chart.chartContainer;
            let rootElement, rootNodesContainerElement, rootHierarchyElement;
            chart.rendererView = domRenderer(chart, chartElement);
            if (!graph) chart.bindNodeEvents(chartElement);
            if (!graph && (chart.options.draggable || chart.options.sortableSiblings)) {
              chart.bindDragDrop(chartElement);
            }
            chartElement.addEventListener("click", (event) => {
              const nativeEvent = nativeOf(event);
              const clickTargetElement = isElementNode(nativeEvent.target) ? nativeEvent.target : null;
              if (!clickTargetElement || !(typeof clickTargetElement.closest === "function" && clickTargetElement.closest(".node"))) {
                if (chart.chart !== chartElement) return;
                if (chart.tree || chart.graph) changeSelection(chart);
                findAll(chartElement, ".node.focused").forEach((el) => el.classList.remove("focused"));
                const activeElement = getDocument().activeElement;
                if (isHtmlElement(activeElement) && chartElement.contains(activeElement) && activeElement.closest(".node")) {
                  activeElement.blur();
                }
              }
            });
            if (typeof getWindow().MutationObserver !== "undefined") {
              chart.triggerInitEvent();
            }
            const isListElementData = isListDatasource(data);
            const datasource = isListElementData ? chart.buildJsonDS(data.firstElementChild) : data;
            if (!graph) prepareNodeData(datasource);
            chart.datasource = datasource;
            setState(chartElement, "datasource", datasource);
            chart.options.data = datasource;
            chart.opts.data = datasource;
            if (!graph) {
              rootNodesContainerElement = getDocument().createElement("ul");
              rootNodesContainerElement.className = "nodes";
              chartElement.appendChild(rootNodesContainerElement);
              if (!isListElementData && Array.isArray(datasource)) {
                rootElement = rootNodesContainerElement;
              } else {
                rootHierarchyElement = getDocument().createElement("li");
                rootHierarchyElement.className = "hierarchy";
                rootNodesContainerElement.appendChild(rootHierarchyElement);
                rootElement = rootHierarchyElement;
              }
              chart.buildHierarchy(rootElement, datasource);
            }
            if (chartContainerElement) {
              chartContainerElement.appendChild(chartElement);
            }
            if (graph) renderGraph(chart, chartElement, graph);
            return chart.rendererView;
          },
          restore() {
            if (options.pan) chart.bindPan();
            if (options.zoom) chart.bindZoom();
            if (viewport) restoreDomViewport(chart, viewport);
          }
        };
      }
    };
    canvas = {
      normalize: (chart, options) => isListDatasource(options.data) ? chart.buildJsonDS(options.data.firstElementChild) : normalizeDatasource(options.data, options.nodeId),
      prepare(chart, { options, normalizedData, graph, states, viewport }) {
        const ui = canvasLibrary();
        const family = Array.isArray(normalizedData) && isFamilySource(normalizedData) ? familyRows(cloneDatasource(normalizedData, states, viewport), 1, void 0, options.nodeId) : void 0;
        if (!graph && !family && !isPlainObject(normalizedData)) {
          throw new TypeError("Canvas requires a tree, grouped family rows or graph data");
        }
        if (!["t2b", "b2t", "l2r", "r2l"].includes(options.direction)) throw new RangeError("Invalid Canvas direction");
        if (options.canvasAutoSize && !getWindow().ResizeObserver) throw new Error("canvasAutoSize requires ResizeObserver");
        if (options.canvasTemplateMode !== void 0 && !["auto", "native", "html"].includes(options.canvasTemplateMode)) {
          throw new TypeError("Expected auto, native or html for canvasTemplateMode");
        }
        if (options.canvasTemplateMode === "native" && options.createNode) throw new TypeError("createNode requires HTML cards");
        const unsupported = ["graphDraggable", "graphClipboard", "edgeTypes"].filter((key) => options[key] && !graph);
        if (unsupported.length) throw new TypeError("Unsupported Canvas options: " + unsupported.join(", "));
        const template = graph ? graph.order.length ? canvasTemplate(options, graph.order[0].data) : void 0 : family ? canvasTemplate(options, family[0][0]) : isPlainObject(normalizedData) ? canvasTemplate(options, normalizedData) : void 0;
        const data = graph?.data ?? family ?? normalizedData;
        return {
          data,
          borrowed: data === normalizedData && isPlainObject(data),
          mount(chartElement) {
            const chartContainerElement = chart.chartContainer;
            if (!chartContainerElement || isListDatasource(data)) throw new TypeError("Canvas requires a chart container and records");
            chart.exportButtonElement?.remove();
            chart.exportButtonElement = null;
            if (Array.isArray(data) || graph || !chart.tree) {
              chart.datasource = data;
              setState(chartElement, "datasource", data);
            } else chart.tree.replaceRoot(data);
            chartElement.classList.add("orgchart-canvas");
            Object.assign(chartElement.style, {
              display: "block",
              width: "100%",
              height: "100%",
              minHeight: "0",
              padding: "0",
              margin: "0",
              overflow: "hidden",
              position: "relative",
              transform: options.direction === "t2b" ? "" : "none",
              touchAction: "none"
            });
            chartContainerElement.appendChild(chartElement);
            return mountCanvasTree(chart, chartElement, chart.tree ?? createTreeModel2(chart), options, ui, viewport, template);
          },
          restore() {
          }
        };
      }
    };
    hosts = { dom, canvas };
  }
});

// src/core/Lifecycle.ts
function releaseChart(orgChart) {
  orgChart.interaction.detach();
  const loads = orgChart.childLoads;
  orgChart.childLoads = void 0;
  loads?.forEach((load) => load.controller.abort());
  orgChart.rendererView?.destroy();
  orgChart.rendererView = void 0;
  orgChart.disposeContextMenu?.();
  orgChart.disposeClipboard?.();
  orgChart.disposeClipboard = void 0;
  orgChart.disposeContextMenu = void 0;
  orgChart.graph?.dispose?.();
  orgChart.graph = void 0;
  orgChart.detachMinimap();
  if (!orgChart.chart) {
    return;
  }
  const initObserver = getState(orgChart.chart, "initMutationObserver");
  if (initObserver) {
    initObserver.disconnect();
  }
  const transitions = getState(orgChart.chart, "pendingTransitions");
  if (transitions) {
    transitions.forEach(function(cancel) {
      cancel();
    });
  }
  orgChart.touchHandled = false;
  orgChart.touchTargetNode = null;
  if (orgChart.exportState) {
    orgChart.exportState.active = false;
    orgChart.exportState.mask.remove();
    orgChart.chartContainer?.classList.remove("canvasContainer");
    orgChart.exportState = null;
  }
  orgChart.chart.remove();
}
var lifecycleMethods;
var init_Lifecycle = __esm({
  "src/core/Lifecycle.ts"() {
    "use strict";
    init_Elements();
    init_NodeRef();
    init_Options();
    init_Clipboard();
    init_ContextMenu();
    init_Navigation();
    init_GraphData();
    init_Hierarchy();
    init_TreeData();
    init_TreeAdapter();
    init_RendererFactory();
    init_CanvasView();
    init_History();
    init_SelectionProjection();
    lifecycleMethods = {
      canUndo: function() {
        return !!this.edits?.past.length;
      },
      canRedo: function() {
        return !!this.edits?.future.length;
      },
      undo: function() {
        return replay(this, true);
      },
      redo: function() {
        return replay(this, false);
      },
      clearHistory: function() {
        if (this.edits) this.edits.past.length = this.edits.future.length = 0;
      },
      //
      init: function(opts) {
        const options = mergeChartOptions(this.defaultOptions, this.opts, opts);
        const connector = options.connectorStyle;
        if (connector && (connector.width !== void 0 && !(Number.isFinite(connector.width) && connector.width > 0) || connector.radius !== void 0 && !(Number.isFinite(connector.radius) && connector.radius >= 0) || connector.route && !["orthogonal", "straight", "bezier"].includes(connector.route))) {
          throw new RangeError("Invalid connector style");
        }
        if (typeof options.history === "number" && (!Number.isSafeInteger(options.history) || options.history < 1)) {
          throw new RangeError("history must be a boolean or a positive integer");
        }
        const factory = rendererFactory(options.renderer);
        const graph = makeGraph(options.data, options);
        const normalizedData = factory.normalize(this, options);
        const previous = this.tree;
        const switching = (graph ? this.graph : previous) && normalizedData === this.datasource && options.renderer !== this.options.renderer && options.visibleLevel === this.options.visibleLevel && options.nodeId === this.options.nodeId;
        const states = switching ? previous?.collapsed : void 0;
        const viewport = switching && this.chartContainer ? this.rendererView?.capture() : void 0;
        if (viewport) viewport.scale = clampValue(viewport.scale, options.zoomoutLimit, options.zoominLimit);
        const clipboardEnabled = graph && (options.graphClipboard ?? options.graphDraggable === true);
        const multiIds = switching && clipboardEnabled && this.chart ? this.interaction.graphIds(this.options.nodeId) : [];
        if (switching && graph && this.graph) {
          for (const [id, vertex] of graph.byId) vertex.collapsed = graphVertex(this.graph, id).collapsed;
          if (viewport?.selected) viewport.selected = graph.byId.get(String(viewport.selected[options.nodeId]))?.data;
        }
        const host = factory.prepare(this, { options, normalizedData, graph, states, viewport });
        const { data, borrowed } = host;
        options.data = data;
        this.opts = options;
        this.options = options;
        const chartContainerElement = this.chartContainer;
        if (!options.history) this.edits = void 0;
        else if (!this.edits || !this.edits.busy && normalizedData !== this.datasource && !switching) {
          this.edits = { past: [], future: [], busy: false };
        }
        releaseChart(this);
        if (!switching) {
          releaseNotes(this);
          this.interaction.reset();
        }
        this.graph = graph;
        const rows = Array.isArray(data) && isFamilySource(data) && data[0]?.length ? data : void 0;
        this.tree = !graph && (rows || !Array.isArray(data)) ? createTreeModel2(this, states, rows, viewport?.visibility, borrowed) : void 0;
        const chartElement = getDocument().createElement("div");
        chartElement.className = "orgchart" + (this.options.chartClass !== "" ? " " + this.options.chartClass : "") + (this.options.direction !== "t2b" ? " " + this.options.direction : "");
        setState(chartElement, "options", this.options);
        if (connector?.color) chartElement.style.setProperty("--oc-line-color", connector.color);
        if (connector?.width) chartElement.style.setProperty("--oc-link-width", `${connector.width}px`);
        if (connector?.dashed) chartElement.classList.add("oc-dashed");
        this.chart = chartElement;
        this.nodeIndex = /* @__PURE__ */ new WeakMap();
        this.touchHandled = false;
        this.touchMoved = false;
        this.touchTargetNode = null;
        this.interaction.select(viewport?.selected);
        this.rendererView = host.mount(chartElement);
        if (this.textLayer) {
          chartElement.append(this.textLayer);
          this.rendererView.syncTextLayer();
        }
        if (chartContainerElement && clipboardEnabled) {
          bindClipboard(this, chartElement, chartContainerElement);
          changeGraphSelection(this, multiIds);
        } else this.clipboard = void 0;
        if (chartContainerElement && options.contextMenu) bindContextMenu(this, chartElement, chartContainerElement, options.contextMenu);
        if (this.options.exportButton) {
          if (!this.exportButtonElement || !this.exportButtonElement.parentElement) {
            this.attachExportButton();
          } else {
            this.exportButtonElement.textContent = this.options.exportButtonName;
          }
        } else if (this.exportButtonElement) {
          this.exportButtonElement.remove();
          this.exportButtonElement = null;
        }
        host.restore();
        setupNavigation(this);
        if (options.minimap) this.attachMinimap();
        return this;
      },
      resetView: function(fit = false) {
        this.interaction.stopAnimation?.();
        if (!this.rendererView) throw new Error("resetView requires an initialized chart");
        this.rendererView.reset(fit);
      },
      resetCanvasView: function(fit = false) {
        if (!this.rendererView || this.options.renderer !== "canvas") throw new Error("resetCanvasView requires the canvas renderer");
        this.resetView(fit);
      },
      destroy: function() {
        releaseChart(this);
        releaseNotes(this);
        this.edits = void 0;
        this.interaction.reset();
        this.tree = void 0;
        this.textLayer = void 0;
        this.clipboard = void 0;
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
        this.nodeIndex = /* @__PURE__ */ new WeakMap();
        return this;
      },
      handleCompactNodes: function() {
        const chartElement = this.chart;
        if (!chartElement) {
          return;
        }
        findAll(chartElement, ".node.compact").forEach(function(compactNodeEl) {
          let compactAncestorCount = 0;
          let currentAncestorElement = compactNodeEl.parentElement;
          while (currentAncestorElement) {
            if (currentAncestorElement.classList && currentAncestorElement.classList.contains("compact")) {
              compactAncestorCount += 1;
            }
            currentAncestorElement = currentAncestorElement.parentElement;
          }
          compactNodeEl.classList.add(compactAncestorCount % 2 === 0 ? "even" : "odd");
        });
      },
      //
      triggerInitEvent: function() {
        const orgChart = this;
        const chartElement = this.chart;
        if (!chartElement || !this.chartContainer) return;
        const options = this.options;
        const MutationObserverCtor = getWindow().MutationObserver;
        const mo = new MutationObserverCtor(function(mutations) {
          mo.disconnect();
          setState(chartElement, "initMutationObserver", null);
          initTime:
            for (let i = 0; i < mutations.length; i++) {
              for (let j = 0; j < mutations[i].addedNodes.length; j++) {
                if (mutations[i].addedNodes[j] === chartElement) {
                  orgChart.handleCompactNodes();
                  if (!chartElement.isConnected) {
                    break initTime;
                  }
                  if (options.initCompleted && typeof options.initCompleted === "function") {
                    options.initCompleted(chartElement);
                  }
                  chartElement.dispatchEvent(createTriggeredEvent("init.orgchart"));
                  break initTime;
                }
              }
            }
        });
        setState(chartElement, "initMutationObserver", mo);
        mo.observe(this.chartContainer, { childList: true });
      },
      triggerShowEvent: function(targetEl, rel) {
        if (targetEl && typeof targetEl.dispatchEvent === "function") {
          const node = getState(targetEl, "sourceData");
          targetEl.dispatchEvent(nodeEvent(this, "show-" + rel + ".orgchart", node, node ? { node, data: snapshotOf(node) } : void 0));
        }
      },
      triggerHideEvent: function(targetEl, rel) {
        if (targetEl && typeof targetEl.dispatchEvent === "function") {
          const node = getState(targetEl, "sourceData");
          targetEl.dispatchEvent(nodeEvent(this, "hide-" + rel + ".orgchart", node, node ? { node, data: snapshotOf(node) } : void 0));
        }
      },
      // add export button for orgchart
      attachExportButton: function() {
        const orgChart = this;
        const chartContainerElement = this.chartContainer;
        let exportButtonElement;
        if (!chartContainerElement || !chartContainerElement.parentElement) {
          return;
        }
        exportButtonElement = getDocument().createElement("button");
        exportButtonElement.className = "oc-export-btn";
        exportButtonElement.textContent = this.options.exportButtonName;
        setState(exportButtonElement, "orgChart", this);
        exportButtonElement.addEventListener("click", function(event) {
          event.preventDefault();
          const result = orgChart.export();
          if (result && typeof result.catch === "function") {
            result.catch(function() {
            });
          }
        });
        this.exportButtonElement = exportButtonElement;
        chartContainerElement.insertAdjacentElement("afterend", exportButtonElement);
      },
      setOptions: function(opts, val) {
        const overrides = typeof opts === "string" ? { [opts]: val } : opts;
        if (!overrides || typeof overrides !== "object") {
          return this;
        }
        const options = mergeChartOptions(this.defaultOptions, this.opts, this.options, overrides);
        const needsRebuild = Object.keys(overrides).some(function(key) {
          return !["pan", "zoom", "minimap", "zoominLimit", "zoomoutLimit", "exportScale", "exportFilename", "exportFileextension"].includes(key);
        });
        if (needsRebuild) {
          return this.init(options);
        }
        this.opts = options;
        this.options = options;
        if (this.chart) {
          setState(this.chart, "options", options);
        }
        this.rendererView?.configure(options, overrides);
        if (Object.prototype.hasOwnProperty.call(overrides, "minimap")) {
          if (options.minimap) {
            this.attachMinimap();
          } else {
            this.detachMinimap();
          }
        }
        return this;
      }
    };
  }
});

// src/core/ReservedFields.ts
var reservedNodeFields;
var init_ReservedFields = __esm({
  "src/core/ReservedFields.ts"() {
    "use strict";
    reservedNodeFields = [
      "id",
      "children",
      "parent_id",
      "parentId",
      "family_id",
      "level",
      "relationship",
      "className",
      "collapsed",
      "compact",
      "hybrid",
      "vertical",
      "associatedCompact",
      "outsider"
    ];
  }
});

// src/core/NodeAPI.ts
function editTarget(chart, target) {
  if (typeof target !== "object") {
    validateNodeId(target);
    return target;
  }
  const record2 = getState(target, "sourceData");
  if (!record2 || !chart.chart?.contains(target) || chart.nodeIndex.get(record2) !== target) {
    throw new RangeError("Expected a mounted node in this chart");
  }
  return record2;
}
function getRelatedNodes(nodeEl, relation) {
  if (typeof nodeEl === "string" || typeof nodeEl === "number") {
    const records = relatedData(this, nodeEl, relation);
    return relation === "parent" ? records.length === 1 ? records[0] : null : records;
  }
  this.rendererView?.browser.requireElements("relations");
  const nodeElement = getElement(nodeEl);
  let nodesContainerEl;
  let childNodesContainerElement;
  let hierarchyEl;
  if (!nodeElement || !nodeElement.classList || !nodeElement.classList.contains("node")) {
    return relation === "parent" ? null : [];
  }
  if (this.graph) {
    const v = this.graph.byId.get(nodeElement.id);
    if (!v || this.nodeIndex.get(v.data) !== nodeElement) return relation === "parent" ? null : [];
    if (relation === "parent") return v.parents.size === 1 ? this.getParents(nodeElement)[0] : null;
    return graphRelations(v, relation).map((peer) => this.nodeIndex.get(peer.data));
  }
  if (relation === "parent") {
    if (nodeElement.parentElement && nodeElement.parentElement.classList.contains("node")) {
      return nodeElement.parentElement;
    }
    nodesContainerEl = nodeElement.closest(".nodes");
    const parentData = nodesContainerEl ? getState(nodesContainerEl, "parentData") : null;
    if (parentData) {
      return this.nodeIndex.get(parentData) || null;
    }
    const previous = nodesContainerEl?.previousElementSibling ?? null;
    return isHtmlElement(previous) ? previous : null;
  } else if (relation === "children") {
    const nestedNodeElements = childrenOf(nodeElement).filter(function(childElement) {
      return childElement.classList.contains("node");
    });
    if (nestedNodeElements.length) {
      return nestedNodeElements.filter(isHtmlElement);
    }
    childNodesContainerElement = getChildNodesContainer(nodeElement);
    if (!childNodesContainerElement) {
      return [];
    }
    return childrenOf(childNodesContainerElement).filter(function(childEl) {
      return childEl.classList && childEl.classList.contains("hierarchy");
    }).flatMap(function(childHierarchyEl) {
      return childrenOf(childHierarchyEl).filter(isHtmlElement).filter(function(element) {
        return element.classList.contains("node");
      });
    });
  } else if (relation === "siblings") {
    if (nodeElement.parentElement && nodeElement.parentElement.classList.contains("node")) {
      return childrenOf(nodeElement.parentElement).filter(isHtmlElement).filter(function(siblingElement) {
        return siblingElement !== nodeElement && siblingElement.classList.contains("node");
      });
    }
    hierarchyEl = nodeElement.closest(".hierarchy");
    if (!hierarchyEl || !hierarchyEl.parentElement) {
      return [];
    }
    return childrenOf(hierarchyEl.parentElement).filter(function(siblingEl) {
      return siblingEl.classList.contains("hierarchy");
    }).flatMap(function(siblingHierarchyEl) {
      return childrenOf(siblingHierarchyEl).filter(isHtmlElement).filter(function(element) {
        return element !== nodeElement && element.classList.contains("node");
      });
    });
  }
  return [];
}
var datasourceMethods;
var init_NodeAPI = __esm({
  "src/core/NodeAPI.ts"() {
    "use strict";
    init_Elements();
    init_NodeRef();
    init_ReservedFields();
    init_Clipboard();
    init_Navigation();
    init_GraphData();
    init_Hierarchy();
    init_TreeAdapter();
    init_TreeData();
    init_History();
    init_Changes();
    init_SelectionProjection();
    init_Commands();
    datasourceMethods = {
      hideParent(node) {
        return this.nodeOperations.hideParent.call(this, node);
      },
      showParent(node) {
        return this.nodeOperations.showParent.call(this, node);
      },
      hideChildren(node) {
        return this.nodeOperations.hideChildren.call(this, node);
      },
      showChildren(node) {
        return this.nodeOperations.showChildren.call(this, node);
      },
      hideSiblings(node, direction) {
        return this.nodeOperations.hideSiblings.call(this, node, direction);
      },
      showSiblings(node, direction) {
        return this.nodeOperations.showSiblings.call(this, node, direction);
      },
      addChildren(target, data) {
        structure(this, editTarget(this, target), "children", data);
      },
      addParent(target, data) {
        structure(this, editTarget(this, target), "parent", data);
      },
      addSiblings(target, data, position) {
        structure(this, editTarget(this, target), "siblings", data, position);
      },
      removeNodes(target) {
        structure(this, editTarget(this, target), "remove");
      },
      searchNodes: function(query) {
        return searchChart(this, query, false);
      },
      filterNodes: function(query) {
        return searchChart(this, query, true);
      },
      clearFilter: function() {
        searchChart(this, "", false);
      },
      selectNodes: function(ids) {
        for (const id of ids) {
          validateNodeId(id);
          resolveRecord(this, id);
        }
        chooseNodes(this, ids, false);
      },
      getSelectedIds: function() {
        const id = this.interaction.selection()?.[this.options.nodeId];
        if (this.interaction.picked?.size) return [...this.interaction.picked.values()];
        if (typeof id === "string" || typeof id === "number") return [id];
        return this.rendererView ? this.interaction.graphIds(this.options.nodeId) : [];
      },
      batch: function(callback) {
        if (!this.rendererView) throw new Error("batch requires an initialized chart");
        if (typeof callback !== "function" || Object.prototype.toString.call(callback) === "[object AsyncFunction]") {
          throw new TypeError("batch requires a synchronous callback");
        }
        const outer = this.changes;
        if (!outer) {
          if (this.edits && !this.edits.busy) this.edits.batch = [];
          this.changes = [];
        }
        try {
          const result = callback();
          if (result && typeof result === "object" && "then" in result) throw new TypeError("batch cannot return a promise");
        } finally {
          if (!outer) {
            commitBatch(this);
            const changes = this.changes;
            this.changes = void 0;
            if (changes) publishChanges(this, changes);
          }
        }
      },
      cancelLoad: function(id) {
        validateNodeId(id);
        const key = String(id);
        const entry = this.childLoads?.get(key);
        if (!entry) return false;
        this.childLoads?.delete(key);
        entry.controller.abort();
        return true;
      },
      loadChildren: function(id, loader) {
        validateNodeId(id);
        if (this.graph) throw new TypeError("loadChildren requires a tree or family");
        if (typeof loader !== "function") throw new TypeError("loadChildren requires a loader");
        const key = String(id);
        const loads = this.childLoads ?? (this.childLoads = /* @__PURE__ */ new Map());
        const pending2 = loads.get(key);
        if (pending2) return pending2.promise;
        const ref = this.getNodeRef(id);
        const controller2 = new (getWindow()).AbortController();
        const { signal } = controller2;
        const cancelled = new Promise((_, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        });
        const request = Promise.resolve().then(() => {
          signal.throwIfAborted();
          return loader(ref, signal);
        });
        const promise = Promise.race([request, cancelled]).then((children2) => {
          signal.throwIfAborted();
          if (!Array.isArray(children2)) throw new TypeError("Child loader must return an array");
          resolveRecord(this, id);
          if (children2.length) this.addChildren(id, children2);
        }).finally(() => {
          if (loads.get(key)?.controller === controller2) loads.delete(key);
        });
        loads.set(key, { controller: controller2, promise });
        return promise;
      },
      getNodeRef: function(id) {
        validateNodeId(id);
        resolveRecord(this, id);
        return liveNode(this, id);
      },
      centerNode: function(id, duration = 0) {
        if (!Number.isFinite(duration) || duration < 0) throw new RangeError("Expected a nonnegative duration in milliseconds");
        this.interaction.stopAnimation?.();
        const view = this.rendererView;
        const model = this.tree;
        if (!view || !model && !this.graph) throw new Error("centerNode requires an initialized chart");
        validateNodeId(id);
        if (this.interaction.included && !this.interaction.included.has(String(id))) {
          resolveRecord(this, id);
          return false;
        }
        if (this.graph) return view.centerNode(graphVertex(this.graph, id).data, void 0, duration);
        const path = model.locate(id);
        return view.centerNode(path[path.length - 1], path, duration);
      },
      selectNode: function(id) {
        const model = this.tree;
        if (!model && !this.graph) throw new Error("Selection requires an initialized chart");
        validateNodeId(id);
        if (this.graph) {
          const vertex = graphVertex(this.graph, id);
          clearGraphMultiSelection(this);
          return changeSelection(this, vertex.data);
        }
        const path = model.locate(id);
        changeSelection(this, path[path.length - 1]);
      },
      clearSelection: function() {
        clearGraphMultiSelection(this);
        changeSelection(this);
        this.graph?.highlight?.();
      },
      getSelectedNode: function() {
        if (!this.rendererView) throw new Error("Selection requires an initialized chart");
        const selected = this.interaction.selection();
        return selected ? snapshotOf(selected) : null;
      },
      updateNode: function(id, patch) {
        if (!isPlainObject(patch)) throw new TypeError("updateNode requires a patch object");
        if ((typeof id !== "string" || !id.length) && (typeof id !== "number" || !Number.isFinite(id))) {
          throw new TypeError("updateNode requires a nonempty string or finite numeric node ID");
        }
        const chart = this.chart;
        if (!chart) return null;
        const opts = this.options;
        const keys = Object.keys(patch);
        for (const key of keys) {
          if (key === opts.nodeId || reservedNodeFields.some((field) => field === key) || ["__proto__", "constructor", "prototype"].includes(key)) {
            throw new TypeError(`updateNode cannot change "${key}"`);
          }
        }
        let record2;
        try {
          record2 = resolveRecord(this, id);
        } catch (error) {
          if (error instanceof RangeError && this.rendererView?.browser.cardForId) return null;
          throw error;
        }
        const card = this.rendererView?.browser.cardForId?.(id) ?? null;
        if (!keys.length) return card;
        const data = updateFields(this, id, record2, patch);
        (card ?? chart).dispatchEvent(nodeEvent(
          this,
          "update.orgchart",
          data,
          { node: card, data: !card && this.graph ? snapshotOf(data) : data }
        ));
        return card;
      },
      buildJsonDS: function(liEl) {
        const orgChart = this;
        const liElement = getElement(liEl);
        let childListElement;
        if (!liElement) {
          return {};
        }
        childListElement = childrenOf(liElement).find(function(childEl) {
          return childEl.tagName === "UL";
        }) || null;
        const jsonNodeData = {
          name: (liElement.firstChild?.textContent ?? "").trim(),
          ...getDatasetSnapshot(liElement)
        };
        if (childListElement) {
          childrenOf(childListElement).forEach(function(childEl) {
            if (childEl.tagName !== "LI") {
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
      loopChart: function(chartEl, includeNodeData) {
        const chartElement = getElement(chartEl);
        let nodeElement;
        includeNodeData = includeNodeData !== null && includeNodeData !== void 0 ? includeNodeData : false;
        if (!chartElement) {
          return {};
        }
        nodeElement = chartElement.classList && chartElement.classList.contains("node") ? chartElement : chartElement.classList && chartElement.classList.contains("hierarchy") ? childrenOf(chartElement).find(function(childEl) {
          return childEl.classList && childEl.classList.contains("node");
        }) : chartElement.querySelector(".node");
        if (!nodeElement || !isHtmlElement(nodeElement)) {
          return {};
        }
        return collectHierarchy(this, nodeElement, includeNodeData);
      },
      //
      addTextBox: function(options) {
        if (!this.chart) throw new Error("addTextBox() requires an initialized chart");
        return createTextBox(this, this.chart, options);
      },
      copySelection: function(items) {
        return storeSelection(this, "copy", items);
      },
      cutSelection: function(items) {
        return storeSelection(this, "cut", items);
      },
      deleteSelection: function() {
        return storeSelection(this, "delete");
      },
      pasteSelection: function(point) {
        return pasteGraphSelection(this, point);
      },
      canPaste: function() {
        return !!readClipboard(this);
      },
      getTextBoxes: function() {
        if (!this.textLayer) return [];
        return Array.from(this.textLayer.querySelectorAll(".oc-text-box"), (box) => ({
          x: parseFloat(box.style.left),
          y: parseFloat(box.style.top),
          width: box.offsetWidth,
          height: box.offsetHeight,
          text: box.querySelector("textarea").value
        }));
      },
      removeTextBox: function(box) {
        if (!this.textLayer || box.parentElement !== this.textLayer) throw new Error("Text box does not belong to this chart");
        forgetNote(this, box);
        box.remove();
        if (!this.textLayer.childElementCount) {
          this.textLayer.remove();
          this.textLayer = void 0;
        }
      },
      getGraph: function() {
        if (!this.graph) throw new Error("getGraph() requires a graph datasource");
        return { nodes: this.graph.data.nodes.map((node) => isPlainObject(node.graphPosition) ? { ...node, graphPosition: { ...node.graphPosition } } : { ...node }), edges: this.graph.data.edges.map((edge) => ({ ...edge })) };
      },
      getEdges: function(filter = {}) {
        if (!this.graph) throw new Error("getEdges() requires a graph datasource");
        return this.graph.data.edges.filter(
          (edge) => (filter.from === void 0 || String(filter.from) === String(edge.from)) && (filter.to === void 0 || String(filter.to) === String(edge.to)) && (filter.kind === void 0 || filter.kind === edge.kind)
        ).map((edge) => ({ ...edge }));
      },
      getParents,
      getHierarchy: function(includeNodeData = false) {
        if (this.graph) return "Error: graph data has no single hierarchy; use getGraph()";
        return this.nodeOperations.getHierarchy.call(this, includeNodeData);
      },
      getFlatDatasource: function() {
        const direct = this.nodeOperations.flatRows;
        if (direct) return direct();
        const hierarchy = this.getHierarchy(true);
        if (typeof hierarchy === "string") {
          return hierarchy;
        }
        const records = [];
        const nodeId = this.options.nodeId;
        let familyIndex = 0;
        const flatten = function(data, parentId, familyId) {
          if (Array.isArray(data)) {
            data.forEach(function(group) {
              const groupId = "family-" + ++familyIndex;
              group.forEach(function(member) {
                flatten(member, parentId, groupId);
              });
            });
            return;
          }
          const record2 = Object.assign({}, data, { parent_id: parentId });
          delete record2.children;
          delete record2.level;
          delete record2.parentId;
          if (familyId !== void 0) {
            record2.family_id = familyId;
          }
          records.push(record2);
          const id = data[nodeId];
          const childParentId = typeof id === "number" || typeof id === "string" ? id : data.id;
          (data.children || []).forEach(function(child) {
            flatten(Array.isArray(child) ? [child] : child, childParentId, void 0);
          });
        };
        flatten(hierarchy, null, void 0);
        return records;
      },
      // detect the exist/display state of related node
      getNodeState: function(nodeEl, relation) {
        const state = this.nodeOperations.getNodeState.call(this, nodeEl, relation);
        if (this.interaction.included && typeof nodeEl !== "object" && !this.interaction.included.has(String(nodeEl))) return { ...state, visible: false };
        return state;
      },
      getParent,
      getChildren,
      getSiblings,
      getRelatedNodes
    };
  }
});

// src/core/InteractionState.ts
var InteractionState;
var init_InteractionState = __esm({
  "src/core/InteractionState.ts"() {
    "use strict";
    InteractionState = class {
      constructor() {
        this.members = /* @__PURE__ */ new Set();
        this.selectedNotes = /* @__PURE__ */ new Set();
        this.placementBlocked = false;
        this.noteKeys = /* @__PURE__ */ new WeakMap();
        this.nextNote = 0;
      }
      get selected() {
        return this.current;
      }
      get graphNodes() {
        return this.members;
      }
      select(node) {
        this.current = node;
      }
      markGraph(node, selected) {
        if (selected) this.members.add(node);
        else this.members.delete(node);
      }
      isSelected(id, key, record2) {
        const current = this.current?.[key];
        return !!this.picked?.has(id) || current != null && String(current) === id || !!record2 && this.members.has(record2);
      }
      get notes() {
        return this.selectedNotes;
      }
      markNote(note, selected) {
        const key = this.noteKey(note);
        if (selected) this.selectedNotes.add(key);
        else this.selectedNotes.delete(key);
      }
      clearNotes() {
        this.selectedNotes.clear();
      }
      connectLegacy(importChanges) {
        this.importLegacy = importChanges;
      }
      graphIds(key) {
        this.importLegacy?.();
        return Array.from(this.graphNodes, (node) => String(node[key]));
      }
      selection() {
        this.importLegacy?.();
        return this.selected;
      }
      replaceGraph(nodes) {
        this.importLegacy?.();
        const previous = [...this.graphNodes];
        this.members.clear();
        for (const node of nodes) this.members.add(node);
        return previous;
      }
      noteKey(note) {
        let key = this.noteKeys.get(note);
        if (key === void 0) {
          key = this.nextNote++;
          this.noteKeys.set(note, key);
        }
        return key;
      }
      detach() {
        this.placementBlocked = false;
        this.importLegacy = void 0;
        this.focus = void 0;
        this.current = void 0;
        this.members.clear();
        this.disposeNavigation?.();
        this.stopAnimation?.();
        this.disposeNavigation = this.stopAnimation = void 0;
      }
      reset() {
        this.clearNotes();
        this.included = this.matches = void 0;
        this.picked = void 0;
      }
      search(ids, included) {
        const reflow = !!(included || this.included);
        this.matches = ids.length ? new Set(ids.map(String)) : void 0;
        this.included = included;
        return reflow;
      }
      prune(exists) {
        if (!this.picked?.size) return false;
        const before = this.picked.size;
        for (const [key, id] of this.picked) if (!exists(id)) this.picked.delete(key);
        return before !== this.picked.size;
      }
    };
  }
});

// src/renderers/DOMBuilder.ts
var renderingMethods;
var init_DOMBuilder = __esm({
  "src/renderers/DOMBuilder.ts"() {
    "use strict";
    init_Elements();
    init_Options();
    init_Drawing();
    init_LayoutRules();
    init_TreeData();
    init_CardStyle();
    init_DOMFamily();
    renderingMethods = {
      createNode: function(data, markup) {
        const opts = this.options;
        const level = typeof data.level === "number" ? data.level : 0;
        if (opts.compact === true && data.children && data.children.length || typeof opts.compact === "function" && opts.compact(data)) {
          data.compact = true;
        }
        const isCompactLayout = usesCompactLayout(data, opts, level);
        const nodeClassName = [
          "node",
          data.className || "",
          data?.outsider ? "outsider" : "",
          level > opts.visibleLevel ? "slide-up" : ""
        ].filter(Boolean).join(" ");
        const titleMarkupParts = [];
        const contentMarkupParts = [];
        const nodeMarkupParts = [];
        const shouldAddParentSymbol = !!(data.children && data.children.length);
        const hasNodeId = !!data[opts.nodeId] || data[opts.nodeId] === 0;
        if (opts.renderer !== "canvas" && data.children && hasNodeId) {
          data.children.flat().forEach(function(child) {
            Object.assign(child, { parentId: data[opts.nodeId] });
          });
        }
        if (shouldAddParentSymbol) {
          titleMarkupParts.push(`<i class="${opts.icons.theme} ${opts.icons.parentNode} parentNodeSymbol"></i>`);
        }
        if (opts.nodeTemplate) {
          nodeMarkupParts.push(describeTemplate(data, opts.nodeTemplate, markup).html);
        } else {
          nodeMarkupParts.push(`<div class="title">${titleMarkupParts.join("")}</div>`);
          if (typeof opts.nodeContent !== "undefined") {
            contentMarkupParts.push('<div class="content"></div>');
          }
          nodeMarkupParts.push(contentMarkupParts.join(""));
        }
        const nodeElement = getDocument().createElement("div");
        if (opts.draggable || opts.sortableSiblings) {
          nodeElement.setAttribute("draggable", "true");
        }
        if (hasNodeId) {
          nodeElement.id = String(data[opts.nodeId]);
        }
        if (data.parentId || data.parentId === 0) {
          nodeElement.setAttribute("data-parent", String(data.parentId));
        }
        nodeElement.className = nodeClassName;
        nodeElement.tabIndex = 0;
        nodeElement.insertAdjacentHTML("beforeend", nodeMarkupParts.join(""));
        if (opts.nodeTemplate) templateParts.set(nodeElement, Array.from(nodeElement.childNodes));
        const surface = nodeElement.appendChild(getDocument().createElement("span"));
        surface.className = "node-surface";
        surface.setAttribute("aria-hidden", "true");
        const description = describeCard(data, opts);
        if (!opts.nodeTemplate) {
          const title = nodeElement.querySelector(":scope > .title");
          if (!title) throw new Error("Default node template is missing its title");
          renderFieldText(title, description.title);
          if (typeof opts.nodeContent !== "undefined") {
            const content = nodeElement.querySelector(":scope > .content");
            if (!content) throw new Error("Default node template is missing its content");
            renderFieldText(content, description.content);
          }
        }
        const storedNodeData = mergeObjects({}, data);
        delete storedNodeData.children;
        setState(nodeElement, "nodeData", storedNodeData);
        setState(nodeElement, "sourceData", data);
        this.nodeIndex.set(data, nodeElement);
        Object.assign(nodeElement, { __ocNodeData: storedNodeData });
        if (isCompactLayout && nodeElement && nodeElement.style) {
          nodeElement.style.gridTemplateColumns = `repeat(${compactColumns(data.children?.length ?? 0)}, auto)`;
        }
        if (opts.nodeStyle) styleCard(nodeElement, description.colors);
        if (opts.createNode) {
          opts.createNode(nodeElement, data);
        }
        return nodeElement;
      },
      // Construct the inferior nodes within a hierarchy
      buildInferiorNodes: function(hierarchyEl, nodeEl, data, level) {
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
        data.children.flat().forEach(function(child) {
          if (data.hybrid || data.vertical) {
            child.vertical = true;
          } else if (data.compact && child.children) {
            child.compact = true;
          } else if (data.compact) {
            child.associatedCompact = true;
          }
        });
        if (opts.verticalLevel && level + 1 >= opts.verticalLevel || data.hybrid || data.vertical) {
          nodesLayerElement = getDocument().createElement("ul");
          nodesLayerElement.className = "nodes";
          if (isHidden) {
            nodesLayerElement.classList.add("hidden");
          }
          if ((opts.verticalLevel && level + 1 === opts.verticalLevel || data.hybrid) && !hierarchyElement.closest(".vertical")) {
            if (!this.tree?.family) nodesLayerElement.classList.add("vertical");
          }
          if (this.tree?.family) nodesLayerElement.classList.add("family-stack");
          hierarchyElement.appendChild(nodesLayerElement);
        } else if (isCompactLayout) {
          if (nodeElement && nodeElement.classList) {
            nodeElement.classList.add("compact");
            if (this.tree?.collapsed.get(data) === false) nodeElement.classList.add("looseMode");
          }
          if (Array.isArray(data.children[0])) {
            nodesLayerElement = getDocument().createElement("ul");
            nodesLayerElement.className = "nodes compact-family";
            if (this.tree?.collapsed.get(data) !== false) nodesLayerElement.classList.add("hidden");
            nodesLayerElement.style.setProperty("--compact-columns", String(Math.ceil(Math.sqrt(data.children.length))));
            hierarchyElement.appendChild(nodesLayerElement);
          }
        } else {
          nodesLayerElement = getDocument().createElement("ul");
          nodesLayerElement.className = isHidden ? "nodes hidden" : "nodes";
          if (isHidden) {
            hierarchyElement.classList.add("isChildrenCollapsed");
          }
          hierarchyElement.appendChild(nodesLayerElement);
        }
        if (nodesLayerElement) {
          const parentNode = nodeElement || hierarchyElement.querySelector(":scope > .node");
          setState(nodesLayerElement, "parentData", parentNode ? getState(parentNode, "sourceData") || data : data);
        }
        if (isFamilySource(data.children)) {
          forEachValue(data.children, function() {
            forEachValue(this, function() {
              this.level = level + 1;
            });
          });
          this.buildHierarchy(nodesLayerElement, data.children);
          if (!isHidden && level + 1 > opts.visibleLevel) {
            for (const group of data.children) for (const member of group) {
              orgChart.nodeIndex.get(member)?.classList.remove("slide-up");
            }
          }
          if (nodesLayerElement?.matches(".compact-family, .family-stack")) {
            placeFamilyGroups(this, nodesLayerElement, data.children);
          }
        } else {
          forEachValue(data.children, function() {
            this.level = level + 1;
            if (isCompactLayout) {
              orgChart.buildHierarchy(nodeElement, this);
            } else {
              const nodeCellElement = getDocument().createElement("li");
              nodeCellElement.className = "hierarchy";
              if (!nodesLayerElement) throw new Error("Missing child hierarchy container");
              nodesLayerElement.appendChild(nodeCellElement);
              orgChart.buildHierarchy(nodeCellElement, this);
              if (!isHidden && level + 1 > opts.visibleLevel) orgChart.nodeIndex.get(this)?.classList.remove("slide-up");
            }
          });
        }
      },
      // recursively build the tree
      buildHierarchy: function(hierarchyEl, data) {
        const orgChart = this;
        const hierarchyElement = getElement(hierarchyEl);
        let level = 0;
        let nodeCollection;
        let nodeElement = null;
        if (!hierarchyElement || Array.isArray(data) && !isFamilySource(data)) {
          return;
        }
        const dataLevel = Array.isArray(data) ? data[0]?.[0]?.level : data.level;
        if (typeof dataLevel === "number" && dataLevel) {
          level = dataLevel;
        } else {
          let currentAncestorElement = hierarchyElement.parentElement;
          while (currentAncestorElement && !currentAncestorElement.matches(".orgchart")) {
            if (currentAncestorElement.classList && currentAncestorElement.classList.contains("nodes")) {
              level += 1;
            }
            currentAncestorElement = currentAncestorElement.parentElement;
          }
          if (Array.isArray(data)) {
            level = Math.max(level, 1);
            forEachValue(data, function() {
              forEachValue(this, function() {
                this.level = level;
              });
            });
          } else {
            data.level = level;
          }
        }
        if (Array.isArray(data)) {
          forEachValue(data, function() {
            const familyNodes = this;
            forEachValue(this, function(i) {
              let spouseNodeElement;
              let wrapperElement;
              const memberNode = orgChart.createNode(this);
              nodeElement = memberNode;
              if (familyNodes.length === 2 && i === 1) {
                spouseNodeElement = orgChart.nodeIndex.get(familyNodes[0]) || null;
                if (spouseNodeElement && spouseNodeElement.parentElement) {
                  spouseNodeElement.after(nodeElement);
                }
                if (this.children && this.children.length && this.children[0].length) {
                  orgChart.buildInferiorNodes(spouseNodeElement ? spouseNodeElement.parentElement : null, nodeElement, this, level);
                }
              } else {
                wrapperElement = getDocument().createElement("li");
                wrapperElement.className = `hierarchy${familyNodes.length > 1 ? " spouse" : ""}${familyNodes.length === 2 ? " couple" : ""}${!!this.outsider === false && familyNodes.length > 2 ? " insider" : ""}`;
                if (i === 0) {
                  wrapperElement.style.setProperty("--ft-width", "50%");
                  wrapperElement.style.setProperty("--ft-left-offset", "50%");
                } else if (i > 0 && i < familyNodes.length - 1) {
                  wrapperElement.style.setProperty("--ft-width", "100%");
                  wrapperElement.style.setProperty("--ft-left-offset", "0px");
                } else {
                  wrapperElement.style.setProperty("--ft-width", "50%");
                  wrapperElement.style.setProperty("--ft-left-offset", "0px");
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
        } else {
          if (Object.keys(data).some(function(key) {
            return key !== "children" && key !== "level";
          })) {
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
      buildChildNode: function(appendToEl, data) {
        const parentHierarchyEl = appendToEl;
        const existingChildNodesElement = parentHierarchyEl ? childrenOf(parentHierarchyEl).find(function(childEl) {
          return childEl.classList && childEl.classList.contains("nodes");
        }) || null : null;
        const orgChart = this;
        if (!parentHierarchyEl) {
          return;
        }
        if (!existingChildNodesElement) {
          this.buildHierarchy(parentHierarchyEl, { "children": data });
          return;
        }
        forEachValue(data, function() {
          const childHierarchyElement = getDocument().createElement("li");
          childHierarchyElement.className = "hierarchy";
          existingChildNodesElement.appendChild(childHierarchyElement);
          orgChart.buildHierarchy(childHierarchyElement, this);
        });
      },
      // build the parent node of specific node
      buildParentNode: function(currentRootEl, data) {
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
        currentRootListElement = currentRootElement.closest("ul");
        currentRootHierarchyElement = currentRootElement.closest(".hierarchy");
        parentHierarchyElement = currentRootListElement ? currentRootListElement.closest(".hierarchy") : null;
        newRootWrapperElement = getDocument().createElement("ul");
        newRootWrapperElement.className = "nodes";
        newRootHierarchyElement = getDocument().createElement("li");
        newRootHierarchyElement.className = "hierarchy";
        newRootHierarchyElement.appendChild(this.createNode(data));
        if (currentRootListElement && parentHierarchyElement && currentRootHierarchyElement) {
          newChildNodesElement = getDocument().createElement("ul");
          newChildNodesElement.className = "nodes";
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
          currentRootListElement.classList.add("nodes");
          newRootHierarchyElement.appendChild(currentRootListElement);
        }
      },
      // build the sibling nodes of specific node
      buildSiblingNode: function(nodeChartEl, data) {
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
        const removeIfEmpty = function(containerElement) {
          if (containerElement && !containerElement.children.length) {
            containerElement.remove();
          }
        };
        const getHierarchyChildren = function(containerElement) {
          return containerElement ? childrenOf(containerElement).filter(function(childEl) {
            return childEl.classList && childEl.classList.contains("hierarchy");
          }) : [];
        };
        const getLastNodesChild = function(containerElement) {
          let childElement;
          if (!containerElement) {
            return null;
          }
          childElement = containerElement.lastElementChild;
          while (childElement) {
            if (childElement.classList && childElement.classList.contains("nodes")) {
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
        newSiblingCount = Array.isArray(data) ? data.length : data.children?.length ?? 0;
        existingSiblingCount = nodeChartParentElement && nodeChartParentElement.classList && nodeChartParentElement.classList.contains("nodes") ? getHierarchyChildren(nodeChartParentElement).length : 1;
        siblingCount = existingSiblingCount + newSiblingCount;
        insertPosition = siblingCount > 1 ? Math.floor(siblingCount / 2 - 1) : 0;
        ancestorNodesElement = nodeChartElement.closest(".nodes");
        if (ancestorNodesElement && ancestorNodesElement.parentElement && ancestorNodesElement.parentElement.classList && ancestorNodesElement.parentElement.classList.contains("hierarchy")) {
          parentHierarchyElement = nodeChartParentElement ? nodeChartParentElement.closest(".hierarchy") : null;
          if (Array.isArray(data)) this.buildChildNode(parentHierarchyElement, data);
          newSiblingContainerElement = getLastNodesChild(parentHierarchyElement);
          newSiblingHierarchyElements = getHierarchyChildren(newSiblingContainerElement);
          if (existingSiblingCount > 1 && newSiblingContainerElement !== nodeChartParentElement) {
            existingHierarchyElements = getHierarchyChildren(nodeChartParentElement);
            existingHierarchyElements.forEach(function(existingSiblingEl) {
              if (newSiblingHierarchyElements[0] && newSiblingHierarchyElements[0].parentElement) {
                newSiblingHierarchyElements[0].parentElement.insertBefore(existingSiblingEl, newSiblingHierarchyElements[0]);
              }
            });
            removeIfEmpty(nodeChartParentElement);
          } else if (newSiblingContainerElement !== nodeChartParentElement) {
            insertAnchorElement = newSiblingHierarchyElements[insertPosition] || null;
            if (insertAnchorElement && insertAnchorElement.parentElement) {
              insertAnchorElement.parentElement.insertBefore(nodeChartElement, insertAnchorElement.nextSibling);
            }
            removeIfEmpty(nodeChartParentElement);
          }
        } else {
          newParentHierarchyElement = getDocument().createElement("li");
          newParentHierarchyElement.className = "hierarchy";
          if (nodeChartParentElement) {
            nodeChartParentElement.insertBefore(newParentHierarchyElement, nodeChartParentElement.firstChild);
          }
          this.buildHierarchy(newParentHierarchyElement, data);
          newParentChildrenContainerElement = getLastNodesChild(newParentHierarchyElement);
          insertAnchorElement = newParentChildrenContainerElement ? getHierarchyChildren(newParentChildrenContainerElement)[insertPosition] || null : null;
          if (insertAnchorElement && insertAnchorElement.parentElement) {
            insertAnchorElement.parentElement.insertBefore(nodeChartElement, insertAnchorElement.nextSibling);
          }
        }
      }
      //
    };
  }
});

// src/services/Export.ts
function getPngDataURL(canvas2) {
  const url = canvas2.toDataURL("image/png");
  const prefix = "data:image/png;base64,";
  if (!url.startsWith(prefix) || url.length === prefix.length) {
    throw new Error("Chart export failed: the browser could not encode the canvas as a PNG");
  }
  return url;
}
async function renderTiles(chart, settings) {
  const { width = 2048, height = 2048, signal, onTile, onProgress } = settings;
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0) || typeof onTile !== "function") {
    throw new TypeError("Expected positive integer tile dimensions and an onTile callback");
  }
  const source = chart.chart, adapter = chart.rendererView;
  if (!source || !adapter) throw new Error("Export requires an initialized chart");
  const size = adapter.exportSize();
  const columns = Math.ceil(size.width / width), rows = Math.ceil(size.height / height);
  const total = columns * rows;
  if (!Number.isSafeInteger(total) || total < 1) throw new RangeError("Invalid export dimensions");
  const token = String(++exportSequence);
  function check() {
    signal?.throwIfAborted();
    if (chart.rendererView !== adapter) throw new Error("Chart changed during export");
  }
  for (let index = 0; index < total; index++) {
    check();
    const x = index % columns * width, y = Math.floor(index / columns) * height;
    const region = { x, y, width: Math.min(width, size.width - x), height: Math.min(height, size.height - y) };
    const old = source.getAttribute("data-orgchart-export");
    source.setAttribute("data-orgchart-export", token);
    let image;
    try {
      image = await adapter.browser.snapshot(token, region);
    } finally {
      if (old === null) source.removeAttribute("data-orgchart-export");
      else source.setAttribute("data-orgchart-export", old);
    }
    check();
    await onTile({ ...region, ...image, index, total });
    check();
    onProgress?.(index + 1, total);
    check();
    if (index + 1 < total) await new Promise((resolve) => getWindow().setTimeout(resolve, 0));
  }
  return total;
}
var exportSequence, exportMethods;
var init_Export = __esm({
  "src/services/Export.ts"() {
    "use strict";
    init_Elements();
    init_Dependencies();
    exportSequence = 0;
    exportMethods = {
      exportSVG: function(filename) {
        if (!this.rendererView) throw new Error("Export requires an initialized chart");
        const xml = this.rendererView.vector();
        if (filename) {
          const win = getWindow();
          const url = win.URL.createObjectURL(new win.Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
          const link = getDocument().createElement("a");
          link.download = filename + ".svg";
          link.href = url;
          try {
            link.click();
          } finally {
            win.setTimeout(() => win.URL.revokeObjectURL(url), 1e3);
          }
        }
        return xml;
      },
      exportTiles: function(settings) {
        return renderTiles(this, settings);
      },
      exportPages: async function(settings = {}) {
        const { width = 794, height = 1123, margin = 32, orientation = "portrait" } = settings;
        const landscape = orientation === "landscape";
        const w = landscape ? Math.max(width, height) : Math.min(width, height);
        const h = landscape ? Math.min(width, height) : Math.max(width, height);
        if (![width, height, margin].every(Number.isSafeInteger) || margin < 0 || Math.min(w, h) <= margin * 2 || Math.max(w, h) > 10800 || !["landscape", "portrait"].includes(orientation)) throw new RangeError("Invalid PDF page dimensions");
        settings.signal?.throwIfAborted();
        await ensurePDF();
        const PDF = pdfConstructor();
        if (!PDF) throw new Error("PDF export requires jsPDF");
        const pdf2 = new PDF({ orientation, unit: "px", format: [w, h] });
        const total = await renderTiles(this, {
          ...settings,
          width: w - 2 * margin,
          height: h - 2 * margin,
          onTile(tile) {
            if (tile.index) pdf2.addPage();
            pdf2.addImage(getPngDataURL(tile.canvas), "png", margin, margin, tile.width, tile.height);
          }
        });
        settings.signal?.throwIfAborted();
        pdf2.save((settings.filename ?? this.options.exportFilename) + ".pdf");
        return total;
      },
      exportPDF: function(canvas2, exportFilename, exportScale = 1) {
        let doc;
        const scale = exportScale > 0 ? exportScale : 1;
        const pageScale = Math.min(1 / scale, 10800 / Math.max(canvas2.width, canvas2.height));
        const docWidth = canvas2.width * pageScale;
        const docHeight = canvas2.height * pageScale;
        const PDF = pdfConstructor();
        if (typeof PDF !== "function") {
          throw new Error("PDF export requires jsPDF");
        }
        const png = getPngDataURL(canvas2);
        if (docWidth > docHeight) {
          doc = new PDF({
            orientation: "landscape",
            unit: "px",
            format: [docWidth, docHeight]
          });
        } else {
          doc = new PDF({
            orientation: "portrait",
            unit: "px",
            format: [docHeight, docWidth]
          });
        }
        doc.addImage(png, "png", 0, 0, docWidth, docHeight);
        doc.save(exportFilename + ".pdf");
      },
      //
      exportPNG: function(canvas2, exportFilename) {
        const navigatorObject = getWindow().navigator;
        const chartContainerElement = this.chartContainer;
        let downloadButtonClassName;
        let downloadAnchorElement;
        if (!chartContainerElement) {
          return;
        }
        if (typeof navigatorObject.msSaveBlob === "function" && typeof canvas2.msToBlob === "function") {
          const blob = canvas2.msToBlob();
          if (!blob || blob.size === 0) throw new Error("Chart export failed: the browser returned an empty PNG");
          navigatorObject.msSaveBlob(blob, exportFilename + ".png");
        } else {
          const url = getPngDataURL(canvas2);
          downloadButtonClassName = "download-btn" + (this.options.chartClass !== "" ? " " + this.options.chartClass : "");
          const chartClassNames = this.options.chartClass.split(/\s+/).filter(Boolean);
          downloadAnchorElement = findAll(chartContainerElement, "a.download-btn").find(function(anchorElement) {
            return chartClassNames.every(function(className) {
              return anchorElement.classList.contains(className);
            });
          });
          if (!downloadAnchorElement) {
            downloadAnchorElement = getDocument().createElement("a");
            downloadAnchorElement.className = downloadButtonClassName;
            chartContainerElement.appendChild(downloadAnchorElement);
          }
          this.downloadAnchorElement = downloadAnchorElement;
          downloadAnchorElement.setAttribute("download", exportFilename + ".png");
          downloadAnchorElement.setAttribute("href", url);
          downloadAnchorElement.click();
        }
      },
      //
      export: function(exportFilename, exportFileextension) {
        const orgChart = this;
        const chartContainerElement = this.chartContainer;
        let maskElement;
        let sourceChartElement;
        exportFilename = typeof exportFilename !== "undefined" ? exportFilename : this.options.exportFilename;
        const extension = exportFileextension ?? this.options.exportFileextension;
        if (this.exportState && this.exportState.active || chartContainerElement && findAll(chartContainerElement, ".spinner").some(function(spinner) {
          return !spinner.closest(".mask.hidden");
        })) {
          return false;
        }
        sourceChartElement = this.chart;
        if (!chartContainerElement || !sourceChartElement || !chartContainerElement.contains(sourceChartElement)) {
          return false;
        }
        maskElement = chartContainerElement.querySelector(".mask");
        if (!maskElement) {
          maskElement = getDocument().createElement("div");
          maskElement.className = "mask";
          maskElement.insertAdjacentHTML("beforeend", `<i class="${this.options.icons.theme} ${this.options.icons.spinner} spinner"></i>`);
          chartContainerElement.appendChild(maskElement);
        } else {
          maskElement.classList.remove("hidden");
        }
        this.exportMaskElement = maskElement;
        const exportState = { active: true, mask: maskElement };
        this.exportState = exportState;
        const exportToken = String(++exportSequence);
        const originalExportToken = sourceChartElement.getAttribute("data-orgchart-export");
        sourceChartElement.setAttribute("data-orgchart-export", exportToken);
        chartContainerElement.classList.add("canvasContainer");
        const adapter = orgChart.rendererView;
        const result = Promise.resolve().then(async function() {
          if (extension.toLowerCase() === "pdf") await ensurePDF();
          if (!exportState.active || !adapter || orgChart.rendererView !== adapter) {
            throw new Error("Chart was destroyed during export");
          }
          return adapter.browser.snapshot(exportToken);
        }).then(function({ canvas: canvas2, scale: exportScale }) {
          if (!exportState.active || orgChart.chart !== sourceChartElement) {
            throw new Error("Chart was destroyed during export");
          }
          if (extension.toLowerCase() === "pdf") {
            orgChart.exportPDF(canvas2, exportFilename, exportScale);
          } else {
            orgChart.exportPNG(canvas2, exportFilename);
          }
          return canvas2;
        }).catch(function(error) {
          sourceChartElement.dispatchEvent(createTriggeredEvent("export-error.orgchart", { error }));
          throw error;
        }).finally(function() {
          exportState.active = false;
          maskElement.classList.add("hidden");
          if (originalExportToken === null) {
            sourceChartElement.removeAttribute("data-orgchart-export");
          } else {
            sourceChartElement.setAttribute("data-orgchart-export", originalExportToken);
          }
          if (orgChart.exportState === exportState) {
            chartContainerElement.classList.remove("canvasContainer");
            orgChart.exportState = null;
          }
        });
        exportState.promise = result;
        return result;
      }
    };
  }
});

// src/core/Controller.ts
function isOptions(input) {
  return isPlainObject(input);
}
var ChartConstructor, methods, controller;
var init_Controller = __esm({
  "src/core/Controller.ts"() {
    "use strict";
    init_Elements();
    init_Lifecycle();
    init_NodeAPI();
    init_InteractionState();
    init_DragDrop();
    init_Viewport();
    init_DOMControls();
    init_RendererFactory();
    init_GraphData();
    init_TreeData();
    init_DOMBuilder();
    init_Export();
    init_Minimap();
    ChartConstructor = function(...args) {
      if (!(this instanceof ChartConstructor)) {
        return Reflect.construct(ChartConstructor, args);
      }
      const [elem, opts] = args;
      if (isOptions(elem) && !opts) {
        this.opts = elem;
        this.chartContainer = getElement(elem.chartContainer || elem.container);
      } else {
        this.chartContainer = getElement(elem);
        this.opts = opts || {};
      }
      this.chart = null;
      Object.defineProperty(this, "nodeOperations", { get: () => nodeOperations(this) });
      this.interaction = new InteractionState();
      this.exportButtonElement = null;
      this.defaultOptions = {
        "icons": {
          "theme": "oci",
          "parentNode": "oci-menu",
          "expandToUp": "oci-chevron-up",
          "collapseToDown": "oci-chevron-down",
          "collapseToLeft": "oci-chevron-left",
          "expandToRight": "oci-chevron-right",
          "backToCompact": "oci-corner-top-left",
          "backToLoose": "oci-corner-bottom-right",
          "collapsed": "oci-plus-square",
          "expanded": "oci-minus-square",
          "spinner": "oci-spinner"
        },
        "nodeTitle": "name",
        "nodeId": "id",
        "toggleSiblingsResp": false,
        "visibleLevel": 999,
        "chartClass": "",
        "exportButton": false,
        "exportButtonName": "Export",
        "exportFilename": "OrgChart",
        "exportFileextension": "png",
        "exportScale": 2,
        "draggable": false,
        "sortableSiblings": false,
        "direction": "t2b",
        "renderer": "dom",
        "pan": false,
        "graphDraggable": false,
        "minimap": false,
        "zoom": false,
        "zoominLimit": 7,
        "zoomoutLimit": 0.5
      };
      if (this.chartContainer) {
        this.init();
      }
    };
    if (false) {
      Object.defineProperty(ChartConstructor, "__testing__", {
        value: {
          getState: getState2,
          setState: setState2
        }
      });
    }
    methods = {
      ...lifecycleMethods,
      ...minimapMethods,
      ...viewportMethods,
      ...datasourceMethods,
      ...controlMethods,
      ...dragDropMethods,
      ...externalDropMethods,
      ...renderingMethods,
      ...exportMethods
    };
    ChartConstructor.prototype = { constructor: ChartConstructor, ...methods };
    controller = Object.assign(ChartConstructor, { compareGraphs });
  }
});

// src/orgchart.ts
var require_orgchart = __commonJS({
  "src/orgchart.ts"(exports, module) {
    "use strict";
    init_Controller();
    var OrgChart2 = controller;
    module.exports = OrgChart2;
  }
});

// src/browser.mjs
var import_orgchart = __toESM(require_orgchart(), 1);
init_Dependencies();
installLoaders({
  async canvas() {
    const engine = await import("leafer-ui");
    await import("@leafer-in/viewport");
    return engine;
  },
  async html() {
    return (await import("html2canvas")).default;
  },
  async pdf() {
    return (await import("jspdf")).jsPDF;
  }
});
var export_default = import_orgchart.default;
export {
  export_default as default,
  loadCanvas
};
//# sourceMappingURL=orgchart.mjs.map
