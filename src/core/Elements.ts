import type OrgChart = require('../orgchart');
import { type ChartWindow, type NodeAction } from './Options';

const elementDataStore = new WeakMap();
export const templateParts = new WeakMap<HTMLElement, ChildNode[]>();
const fieldTexts = new WeakMap<Element, Text>();
const window = globalThis.window as ChartWindow;
const document = globalThis.document;
export const getWindow = (): ChartWindow => (typeof globalThis !== 'undefined' && globalThis.window ? globalThis.window : window);
export const getDocument = () => {
  const currentWindow = getWindow();
  return currentWindow && currentWindow.document
    ? currentWindow.document
    : (typeof globalThis !== 'undefined' && globalThis.document ? globalThis.document : document);
};

export const isNode = (value: unknown): value is Node => !!value && typeof value === 'object' && 'nodeType' in value && typeof value.nodeType === 'number';
export const isElementNode = (value: EventTarget | null | undefined): value is Element =>
  !!value && 'nodeType' in value && value.nodeType === 1;
export const isHtmlElement = (value: EventTarget | null): value is HTMLElement =>
  isElementNode(value) && value.namespaceURI === 'http://www.w3.org/1999/xhtml';
export const isStyledElement = (element: Element): element is HTMLElement | SVGElement | MathMLElement => 'style' in element;
const isNodeList = (value: unknown): value is ArrayLike<unknown> => !!value && typeof value === 'object' && 'length' in value && typeof value.length === 'number' && !isNode(value);
const isHtmlString = (value: unknown) => typeof value === 'string' && value.trim().startsWith('<') && value.trim().endsWith('>');
const unique = <T>(elements: T[]): T[] => Array.from(new Set(elements.filter(Boolean)));

export function getElement(input: unknown, context?: ParentNode): HTMLElement | null {
  const node = normalizeInput(input, context || getDocument())[0];
  return isHtmlElement(node) ? node : null;
}

export function getElements(input: unknown, context?: ParentNode): HTMLElement[] {
  return normalizeInput(input, context || getDocument()).filter((node): node is HTMLElement => isHtmlElement(node));
}

export function findAll<E extends Element = HTMLElement>(parent: ParentNode, selector: string): E[] {
  return Array.from(parent.querySelectorAll<E>(selector));
}

export function childrenOf(parent: Element): Element[] {
  return Array.from(parent.children);
}

export function getChildNodesContainer(nodeElement: Element) {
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

export function getChildControlNode(nodeElement: HTMLElement) {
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

export function isListDatasource(data: OrgChart.DataSource): data is HTMLUListElement {
  return isNode(data) && isElementNode(data) && data.tagName === 'UL';
}
export function forEachValue<T>(collection: ArrayLike<T>, callback: (this: T, key: number, value: T) => unknown) {
  for (let index = 0; index < collection.length; index += 1) {
    if (callback.call(collection[index], index, collection[index]) === false) {
      break;
    }
  }
}

export function createEventLike(type: string) {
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

function normalizeSelector(selector: string) {
  if (!selector) {
    return selector;
  }
  return selector.replace(/:not\("([^"]+)"\)/g, ':not($1)');
}

function parseSelector(selector: string) {
  const normalizedSelector = normalizeSelector(selector || '*');
  const meta = {
    selector: normalizedSelector,
    first: false,
    last: false,
    gt: null as number | null,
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

export function isVisibleElement(element: Element | null, cache?: WeakMap<Element, boolean>): boolean {
  if (!element || element.nodeType !== 1) {
    return false;
  }
  const visited: Element[] = [];
  let visible = true;
  let currentElement: Element | null = element;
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

function matchesSelector(element: Element, selector: string) {
  if (!selector || selector === '*') {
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

function filterBySelector(elements: Element[], selector: string) {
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

export function createNodesFromHtml(html: string) {
  const template = getDocument().createElement('template');
  template.innerHTML = html.trim();
  return Array.from(template.content.childNodes);
}

export function renderFieldText(field: Element, value: unknown) {
  let text = fieldTexts.get(field);
  if (!text || !field.contains(text)) {
    // An inline editor may have replaced the original text node. Leave icons and other elements alone.
    text = Array.from(field.childNodes).find((part): part is Text => part.nodeType === 3)
      || field.appendChild(field.ownerDocument.createTextNode(''));
    fieldTexts.set(field, text);
  }
  text.data = String(value ?? '');
}

function toDataKey(key: string) {
  return String(key).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function getStoredState(element: object) {
  if (!elementDataStore.has(element)) {
    elementDataStore.set(element, {});
  }
  return elementDataStore.get(element);
}

export function setState(element: object, key: string, value: unknown) {
  const store = getStoredState(element);
  store[toDataKey(key)] = value;
}

export function getState(element: object, key: string) {
  const store = getStoredState(element);
  const normalizedKey = toDataKey(key);
  if (Object.prototype.hasOwnProperty.call(store, normalizedKey)) {
    return store[normalizedKey];
  }
  return undefined;
}

export function getDatasetSnapshot(element: HTMLElement) {
  return element.dataset ? Object.assign({}, element.dataset) : {};
}

function normalizeInput(input: unknown, context: ParentNode): Node[] {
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
    const select = function (parent: ParentNode) {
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

export function createTriggeredEvent(eventLike: string | { type: string }, extraData?: object) {
  const type = typeof eventLike === 'string' ? eventLike : eventLike.type;
  const event = new (getWindow().CustomEvent)(type, {
    bubbles: true,
    cancelable: true,
    detail: extraData
  });
  return Object.assign(event, { originalEvent: event, data: extraData, delegateTarget: null as HTMLElement | null });
}

export function waitForTransition(element: HTMLElement, callback: (event: NodeAction) => void) {
  const chart = element.closest('.orgchart');
  let pending = chart ? getState(chart, 'pendingTransitions') : null;
  if (chart && !pending) {
    pending = new Set();
    setState(chart, 'pendingTransitions', pending);
  }
  const style = getWindow().getComputedStyle(element);
  const durations = (style.transitionDuration || '0.3s').split(',');
  const delays = (style.transitionDelay || '0s').split(',');
  const milliseconds = function (value: string) {
    return parseFloat(value) * (value.trim().endsWith('ms') ? 1 : 1000) || 0;
  };
  const duration = Math.max.apply(Math, durations.map(function (value, index) {
    return milliseconds(value) + milliseconds(delays[index % delays.length]);
  }));
  let timer: number | undefined;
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
  const finish = function (event?: TransitionEvent) {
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
  } else {
    Promise.resolve().then(function () { finish(); });
  }
}
