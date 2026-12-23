import type OrgChart = require('../orgchart');
import { type ActiveChart, type RuntimeChart } from '../core/ChartState';
import {
  childrenOf, createNodesFromHtml, findAll, forEachValue, getChildControlNode,
  getChildNodesContainer, getDocument, getElement, getElements, getState, isElementNode,
  isHtmlElement, isNode, setState, waitForTransition
} from '../core/Elements';
import { changeSelection } from '../core/NodeRef';
import { type Branches, type NodeAction } from '../core/Options';
import { usesCompactLayout } from '../models/LayoutRules';
import { cloneDatasource } from '../models/TreeData';
import { requireTree } from '../core/TreeAdapter';
import { setSideArrow } from '../renderers/DOMFamily';
import { domNodes, renderedNode } from '../renderers/DOMNodes';

export function toggleDomFamily(chart: RuntimeChart, target: HTMLElement | OrgChart.Id, relation: 'parent' | 'siblings',
  hide: boolean, direction?: 'left' | 'right') {
  const view = chart.domFamily?.groupsView;
  const card = renderedNode(chart, target);
  if (!view || !card || card.closest('.hidden')) return;
  view.change(getState(card, 'sourceData'), relation, hide, direction);
  view.apply(chart);
}

export const visibilityMethods = {
  hideParentEnd: function (event: NodeAction) {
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
  hideParent: function (nodeEl: HTMLElement | OrgChart.Id) {
    return (this.rendererView?.nodes ?? domNodes).hideParent.call(this, nodeEl);
  },
  showParentEnd: function (event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const animatedNodeElement = getElement(event.animatedNode || nativeEvent.animatedNode || nativeEvent.target);
    const nodeElement = getElement(event.node || nativeEvent.node);

    if (animatedNodeElement && animatedNodeElement.classList) {
      animatedNodeElement.classList.remove('sliding');
    }
    this.refreshNodeControls(nodeElement);
  },
  // show the parent node of the specified node
  showParent: function (nodeEl: HTMLElement | OrgChart.Id) {
    return (this.rendererView?.nodes ?? domNodes).showParent.call(this, nodeEl);
  },
  stopAjax: function (nodeLevelEl: Element) {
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
  isVisibleNode: function (index: number, elem: HTMLElement) {
    return this.getNodeState(elem).visible;
  },
  isCompactDescendant: function (index: number, elem: HTMLElement) {
    return !!(elem && elem.parentElement && elem.parentElement.matches('.node.compact'));
  },
  // do some necessary cleanup tasks when hide animation is finished
  hideChildrenEnd: function (event: NodeAction) {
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
  hideChildren: function (nodeEl: HTMLElement | OrgChart.Id) {
    return (this.rendererView?.nodes ?? domNodes).hideChildren.call(this, nodeEl);
  },
  //
  showChildrenEnd: function (event: NodeAction) {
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
  showChildren: function (nodeEl: HTMLElement | OrgChart.Id) {
    return (this.rendererView?.nodes ?? domNodes).showChildren.call(this, nodeEl);
  },
  //
  hideSiblingsEnd: function (event: NodeAction) {
    const orgChart = this;
    const nativeEvent = event.originalEvent || event;
    const nodeElement = getElement(event.node || nativeEvent.node);
    const nodeContainerElement = getElement(event.nodeContainer || nativeEvent.nodeContainer);
    let direction = typeof event.direction !== 'undefined' ? event.direction : nativeEvent.direction;
    const animatedNodeElements = event.animatedNodes || nativeEvent.animatedNodes;

    if (typeof direction === 'undefined') {
      direction = nativeEvent.direction;
    }
    let siblingElements: Element[] = [];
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
      } else if (direction === 'right') {
        currentSiblingElement = nodeContainerElement.nextElementSibling;
        while (currentSiblingElement) {
          if (!currentSiblingElement.classList.contains('hidden')) {
            siblingElements.push(currentSiblingElement);
          }
          currentSiblingElement = currentSiblingElement.nextElementSibling;
        }
      } else if (nodeContainerElement.parentElement) {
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
  hideSiblings: function (nodeEl: HTMLElement | OrgChart.Id, direction?: 'left' | 'right') {
    return (this.rendererView?.nodes ?? domNodes).hideSiblings.call(this, nodeEl, direction);
  },
  //
  showSiblingsEnd: function (event: NodeAction) {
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
  showRelatedParentEnd: function(event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const animatedNodeElement = getElement(event.animatedNode || nativeEvent.animatedNode || nativeEvent.target);

    if (animatedNodeElement && animatedNodeElement.classList) {
      animatedNodeElement.classList.remove('sliding');
    }
  },
  // show the sibling nodes of the specified node
  showSiblings: function (nodeEl: HTMLElement | OrgChart.Id, direction?: 'left' | 'right') {
    return (this.rendererView?.nodes ?? domNodes).showSiblings.call(this, nodeEl, direction);
  },
  // start up loading status for requesting new nodes
  startLoading: function (edgeEl: HTMLElement) {
    const edgeElement = getElement(edgeEl);
    const chartElement = this.chart;
    let nodeElement;
    let spinnerElement: Element | null;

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
          const style = (childEl as HTMLElement | SVGElement).style;
          setState(childEl, 'loadingOriginalOpacity', style.opacity);
          style.opacity = '0.2';
        }
      });
    }
    setState(chartElement, 'inAjax', true);
    findAll<HTMLButtonElement>(getDocument(), '.oc-export-btn').filter(function (this: ActiveChart, exportButtonEl) {
      return !getState(exportButtonEl, 'orgChart') || getState(exportButtonEl, 'orgChart') === this;
    }, this).forEach(function (exportButtonEl) {
      exportButtonEl.disabled = true;
    });
    return true;
  },
  // terminate loading status for requesting new nodes
  endLoading: function (edgeEl: HTMLElement) {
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
        if (!('style' in childEl)) return;
        const style = (childEl as HTMLElement | SVGElement).style;
        style.opacity = getState(childEl, 'loadingOriginalOpacity') || '';
        if (!style.cssText) {
          childEl.removeAttribute('style');
        }
      });
      setState(nodeElement, 'loadingEdge', null);
      if (this.isInAction(nodeElement)) {
        this.nodeEnterLeaveHandler({ type: 'mouseenter', node: nodeElement });
      } else {
        this.removeNodeControls(nodeElement);
      }
    }
    setState(chartElement, 'inAjax', false);
    findAll<HTMLButtonElement>(getDocument(), '.oc-export-btn').filter(function (this: ActiveChart, exportButtonEl) {
      return !getState(exportButtonEl, 'orgChart') || getState(exportButtonEl, 'orgChart') === this;
    }, this).forEach(function (exportButtonEl) {
      exportButtonEl.disabled = false;
    });
  },
  // whether the cursor is hovering over the node
  isInAction: function (nodeEl: HTMLElement | null) {
    const nodeElement = getElement(nodeEl);
    return !!nodeElement && nodeElement.classList.contains('controls-active');
  },
  renderNodeControls: function (nodeEl: HTMLElement) {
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
    const controls: string[] = [];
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
        const isLoose = nodeElement.classList.contains('looseMode');
        controls.push(`<i class="${icons.theme} ${icons.backToCompact} backToCompactSymbol${isLoose ? '' : ' hidden'}"></i>`);
        controls.push(`<i class="${icons.theme} ${icons.backToLoose} backToLooseSymbol${isLoose ? ' hidden' : ''}"></i>`);
      }
    } else if (!data.associatedCompact) {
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
    const newControls = createNodesFromHtml(controls.join('')).filter((node): node is HTMLElement => isHtmlElement(node));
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
        } else {
          control.tabIndex = 0;
          control.setAttribute('role', 'button');
          control.setAttribute('aria-label', label);
          control.title = label;
          nodeElement.insertBefore(control, nodeElement.querySelector(':scope > .node'));
        }
      });
    } finally {
      setState(nodeElement, 'updatingControls', false);
    }
  },
  removeNodeControls: function (nodeEl: HTMLElement) {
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
    } finally {
      setState(nodeElement, 'updatingControls', false);
    }
  },
  refreshNodeControls: function (nodeEl?: HTMLElement | null) {
    const nodeElement = getElement(nodeEl);
    const familyElement = nodeElement ? nodeElement.parentElement : null;
    const relatedNodes = familyElement && familyElement.classList.contains('couple')
      ? childrenOf(familyElement).filter(isHtmlElement).filter(function (element) { return element.classList.contains('node'); })
      : nodeElement ? [nodeElement] : [];
    relatedNodes.forEach(function (this: ActiveChart, relatedNode) {
      const titleElement = relatedNode.querySelector(':scope > .title');
      const symbol = titleElement ? titleElement.querySelector('.parentNodeSymbol') : null;
      const hasChildren = this.getNodeState(getChildControlNode(relatedNode), 'children').exist;
      if (titleElement && hasChildren && !symbol) {
        titleElement.insertAdjacentHTML('afterbegin', `<i class="${this.options.icons.theme} ${this.options.icons.parentNode} parentNodeSymbol"></i>`);
      } else if (!hasChildren && symbol) {
        symbol.remove();
      }
    }, this);
    if (this.chart) {
      findAll(this.chart, '.node.controls-active').forEach(function (this: ActiveChart, activeNode) {
        this.nodeEnterLeaveHandler({ type: 'mouseenter', node: activeNode });
      }, this);
    }
  },
  //
  switchVerticalArrow: function (arrowEl: HTMLElement) {
    const arrowElement = getElement(arrowEl);

    if (!arrowElement || !arrowElement.classList) {
      return;
    }

    arrowElement.classList.toggle(this.options.icons.expandToUp);
    arrowElement.classList.toggle(this.options.icons.collapseToDown);
  },
  //
  switchHorizontalArrow: function (nodeEl: HTMLElement) {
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

    const groups = this.domFamily?.groupsView;
    if (opts.toggleSiblingsResp && groups) {
      const member = getState(nodeElement, 'sourceData');
      if (leftEdgeElement) setSideArrow(leftEdgeElement, true, groups.sideVisible(member, true), opts.icons);
      if (rightEdgeElement) setSideArrow(rightEdgeElement, false, groups.sideVisible(member, false), opts.icons);
    } else if (opts.toggleSiblingsResp && (typeof opts.ajaxURL === 'undefined' || (siblingsContainerElement && getState(siblingsContainerElement, 'siblingsLoaded')))) {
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
    } else {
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
  repaint: function (node: HTMLElement | null) {
    return node?.offsetWidth;
  },
  bindNodeEvents: function (chartElement: HTMLElement) {
    const controlSelector = '.edge, .toggleBtn, .backToCompactSymbol, .backToLooseSymbol';
    const hoveredNodes = new WeakSet<HTMLElement>();
    let keyboardNode: HTMLElement | null = null;
    const route = function (this: ActiveChart, event: Event & Partial<Pick<KeyboardEvent, "key"> & Pick<MouseEvent, "relatedTarget" | "detail"> & Pick<TransitionEvent, "propertyName">>) {
      const target = event.target;
      if (!isElementNode(target)) return;
      const node = target.closest<HTMLElement>('.node');
      if (!node || node.closest('.orgchart') !== chartElement) {
        return;
      }
      const control = target.closest<HTMLElement>(controlSelector);
      const routed = { node: node, compactNode: node, edge: control, toggleButton: control, originalEvent: event };
      if (event.type === 'transitionend' || event.type === 'transitioncancel') {
        if (target === node && event.propertyName && ['transform', 'opacity'].includes(event.propertyName)) {
          this.scheduleMinimapUpdate(true);
        }
      } else if (['mouseenter', 'mouseleave'].includes(event.type)) {
        if (isNode(event.relatedTarget)
          && node.contains(event.relatedTarget)) {
          return;
        }
        if (event.type === 'mouseenter') {
          hoveredNodes.add(node);
        } else {
          hoveredNodes.delete(node);
          if (keyboardNode === node) return;
        }
        this.nodeEnterLeaveHandler(routed);
      } else if (event.type === 'focusin') {
        keyboardNode = node;
        this.nodeEnterLeaveHandler(routed);
      } else if (event.type === 'focusout') {
        if (isElementNode(event.relatedTarget) && event.relatedTarget.closest('.node') === node) return;
        if (keyboardNode === node) keyboardNode = null;
        if (!hoveredNodes.has(node)) this.nodeEnterLeaveHandler(routed);
      } else if (event.type === 'keydown') {
        if (keyboardNode !== node && ['Tab', 'Enter', ' '].includes(event.key || '')) {
          keyboardNode = node;
          this.nodeEnterLeaveHandler(routed);
        }
        if (control && control.parentElement === node && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          control.click();
          if (control.matches('.backToCompactSymbol.hidden, .backToLooseSymbol.hidden')) {
            node.querySelector<HTMLElement>(':scope > .backToCompactSymbol:not(.hidden), :scope > .backToLooseSymbol:not(.hidden)')?.focus();
          }
        }
      } else {
        if (event.detail && keyboardNode === node) keyboardNode = null;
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
  nodeEnterLeaveHandler: function (event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const eventType = nativeEvent.type;
    const nodeElement = event.node || getElement(nativeEvent.currentTarget);
    if (!nodeElement) return;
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
  nodeClickHandler: function (event: NodeAction) {
    const chartElement = this.chart;
    const nativeEvent = event.originalEvent || event;
    const nodeElement = event.node || getElement(nativeEvent.currentTarget);
    if (!nodeElement) return;

    if (!chartElement || !nodeElement || !nodeElement.classList) {
      return;
    }
    if (isElementNode(nativeEvent.target) && nativeEvent.target.closest('.node') !== nodeElement) {
      return;
    }

    const data = getState(nodeElement, 'sourceData');
    if ((this.tree || this.domFamily) && data && this.nodeIndex.get(data) === nodeElement) {
      changeSelection(this, data);
    } else {
      findAll(chartElement, '.focused').forEach(el => el.classList.remove('focused'));
      nodeElement.classList.add('focused');
    }
    if (!this.isInAction(nodeElement)) {
      nodeElement.focus({ preventScroll: true });
    }
  },
  addAncestors: function (data: OrgChart.NodeData, parentId: OrgChart.Id) {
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
  addDescendants:function (data: Branches, parentEl: HTMLElement | OrgChart.Id) {
    if (typeof parentEl !== 'object') return this.addChildren(parentEl, data);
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
    forEachValue<OrgChart.NodeData | OrgChart.NodeData[]>(data, function () {
      const descendantHierarchyElement = getDocument().createElement('li');

      descendantHierarchyElement.className = 'hierarchy';
      descendantsElement.appendChild(descendantHierarchyElement);
      orgChart.buildHierarchy(descendantHierarchyElement, this);
    });
  },
  //
  HideFirstParentEnd: function (event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const previousEdge = getElement(event.topEdge || nativeEvent.topEdge);
    const nodeElement = getElement(event.node || nativeEvent.node) || (previousEdge ? previousEdge.parentElement : null);
    const topEdgeElement = nodeElement ? nodeElement.querySelector(':scope > .topEdge') : null;

    if (this.isInAction(nodeElement)) {
      this.refreshNodeControls(nodeElement);
    }
  },
  // actions on clinking top edge of a node
  topEdgeClickHandler: function (event: NodeAction) {
    const orgChart = this;
    const nativeEvent = event.originalEvent || event;
    const nodeElement = event.node || getElement(nativeEvent.currentTarget);
    if (!nodeElement) return;
    const topEdgeElement = getElement(event.edge || nativeEvent.target);
    const parentEl = this.getParent(nodeElement);
    const parentState = this.getNodeState(nodeElement, 'parent');
    let parentSliding;
    let parentHiding;
    if (parentState.exist) {
      parentSliding = !!(parentEl && parentEl.classList && parentEl.classList.contains('sliding'));
      parentHiding = !!(parentEl && parentEl.classList && parentEl.classList.contains('slide-down'));
      if (parentSliding) { return; }
      // hide the ancestor nodes and sibling nodes of the specified node
      if (parentState.visible && !parentHiding) {
        this.hideParent(nodeElement);
        if (parentEl) {
          waitForTransition(parentEl, function (transitionEvent: NodeAction) {
            transitionEvent.node = nodeElement;
            orgChart.HideFirstParentEnd(transitionEvent);
          });
        }
        this.triggerHideEvent(nodeElement, 'parent');
      } else { // show the ancestors and siblings
        this.showParent(nodeElement);
        this.triggerShowEvent(nodeElement, 'parent');
      }
    }
  },
  // actions on clinking bottom edge of a node
  bottomEdgeClickHandler: function (event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const nodeElement = event.node || getElement(nativeEvent.currentTarget);
    if (!nodeElement) return;
    const childControlNode = getChildControlNode(nodeElement);
    const childrenState = this.getNodeState(childControlNode, 'children');
    let childNodesContainerElement;
    let childNodeElements;
    if (childrenState.exist) {
      childNodesContainerElement = getChildNodesContainer(childControlNode);
      childNodeElements = childNodesContainerElement ? this.getChildren(childControlNode) : [];
      if (childNodeElements.some(function (childNodeEl: HTMLElement) { return childNodeEl.classList.contains('sliding'); })) { return; }
      // hide the descendant nodes of the specified node
      if (childrenState.visible) {
        this.hideChildren(childControlNode);
        this.triggerHideEvent(nodeElement, 'children');
      } else { // show the descendants
        this.showChildren(childControlNode);
        this.triggerShowEvent(nodeElement, 'children');
      }
    }
  },
  // actions on clicking horizontal edges
  hEdgeClickHandler: function (event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const nodeElement = event.node || getElement(nativeEvent.currentTarget);
    if (!nodeElement) return;
    const edgeElement = getElement(event.edge || nativeEvent.target);
    const opts = this.options;
    const siblingsState = this.getNodeState(nodeElement, 'siblings');
    const groups = this.domFamily?.groupsView;
    if (opts.toggleSiblingsResp && groups && edgeElement) {
      const left = edgeElement.classList.contains('leftEdge');
      const visible = groups.sideVisible(getState(nodeElement, 'sourceData'), left);
      if (visible === undefined) return;
      const direction = left ? 'left' : 'right';
      if (visible) {
        this.hideSiblings(nodeElement, direction);
        this.triggerHideEvent(nodeElement, 'siblings');
      } else {
        this.showSiblings(nodeElement, direction);
        this.triggerShowEvent(nodeElement, 'siblings');
      }
      return;
    }
    let hierarchyElement: Element | null;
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
      if (this.getSiblings(nodeElement).some(function (siblingEl: HTMLElement) {
        return siblingEl.classList.contains('sliding');
      }) || siblingElements.some(function (siblingEl) {
        return siblingEl.querySelector('.sliding');
      })) { return; }
      if (opts.toggleSiblingsResp) {
        previousSiblingElement = hierarchyElement ? hierarchyElement.previousElementSibling : null;
        nextSiblingElement = hierarchyElement ? hierarchyElement.nextElementSibling : null;
        if (edgeElement && edgeElement.classList && edgeElement.classList.contains('leftEdge')) {
          if (previousSiblingElement && previousSiblingElement.classList.contains('hidden')) {
            this.showSiblings(nodeElement, 'left');
            this.triggerShowEvent(nodeElement,'siblings');
          } else {
            this.hideSiblings(nodeElement, 'left');
            this.triggerHideEvent(nodeElement, 'siblings');
          }
        } else {
          if (nextSiblingElement && nextSiblingElement.classList.contains('hidden')) {
            this.showSiblings(nodeElement, 'right');
            this.triggerShowEvent(nodeElement,'siblings');
          } else {
            this.hideSiblings(nodeElement, 'right');
            this.triggerHideEvent(nodeElement, 'siblings');
          }
        }
      } else {
        if (siblingsState.visible) {
          this.hideSiblings(nodeElement);
          this.triggerHideEvent(nodeElement, 'siblings');
        } else {
          this.showSiblings(nodeElement);
          this.triggerShowEvent(nodeElement, 'siblings');
        }
      }
    }
  },
  // show the compact node's children in the compact mode
  backToCompactHandler: function (event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const compactNodeEl = event.compactNode || getElement(nativeEvent.currentTarget);
    let nestedLooseModeElements;
    let backToCompactSymbolElement;
    let backToLooseSymbolElement;

    if (!compactNodeEl) {
      return;
    }

    compactNodeEl.classList.remove('looseMode');
    (this.tree ?? this.domFamily)?.recordCollapse(compactNodeEl, true);
    const familyContainer = getChildNodesContainer(compactNodeEl);
    if (familyContainer && familyContainer.classList.contains('compact-family')) {
      familyContainer.classList.add('hidden');
    }
    nestedLooseModeElements = findAll(compactNodeEl, '.looseMode').concat(
      familyContainer ? findAll(familyContainer, '.looseMode') : []
    );
    nestedLooseModeElements.forEach((nestedLooseModeEl) => {
      (this.tree ?? this.domFamily)?.recordCollapse(nestedLooseModeEl, true);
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
  backToLooseHandler: function (event: NodeAction) {
    const nativeEvent = event.originalEvent || event;
    const compactNodeEl = event.compactNode || getElement(nativeEvent.currentTarget);
    let backToLooseSymbolElement;
    let backToCompactSymbolElement;

    if (!compactNodeEl) {
      return;
    }

    compactNodeEl.classList.add('looseMode');
    (this.tree ?? this.domFamily)?.recordCollapse(compactNodeEl, false);
    const familyContainer = getChildNodesContainer(compactNodeEl);
    if (familyContainer && familyContainer.classList.contains('compact-family')) {
      familyContainer.classList.remove('hidden');
    }
    this.getChildren(compactNodeEl).forEach(function (childElement: HTMLElement) {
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
  expandVNodesEnd: function (event: NodeAction) {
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
  collapseVNodesEnd: function (event: NodeAction) {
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
  toggleVNodes: function (event: NodeAction) {
    const orgChart = this;
    const nativeEvent = event.originalEvent || event;
    const toggleBtnEl = event.toggleButton || getElement(nativeEvent.target);
    const descendantWrapperElement = toggleBtnEl && toggleBtnEl.parentElement
      ? this.domFamily ? getChildNodesContainer(toggleBtnEl.parentElement) : toggleBtnEl.parentElement.nextElementSibling : null;
    let descendantNodeElements;
    let childNodeElements;

    if (!toggleBtnEl || !descendantWrapperElement) {
      return;
    }

    descendantNodeElements = findAll(descendantWrapperElement, '.node');
    childNodeElements = childrenOf(descendantWrapperElement).map(function (childEl) {
      return childEl.querySelector<HTMLElement>('.node');
    }).filter(node => node !== null);
    if (childNodeElements.some(function (childNodeEl) { return childNodeEl.classList.contains('sliding'); })) { return; }
    toggleBtnEl.classList.toggle(this.options.icons.collapsed);
    toggleBtnEl.classList.toggle(this.options.icons.expanded);
    const expanding = descendantWrapperElement.classList.contains('hidden') || descendantNodeElements[0]?.classList.contains('slide-up');
    if (toggleBtnEl.parentElement) (this.tree ?? this.domFamily)?.recordCollapse(toggleBtnEl.parentElement, !expanding);
    if (expanding) {
      descendantWrapperElement.classList.remove('hidden');
      this.repaint(childNodeElements[0]);
      childNodeElements.forEach(function (childNodeEl) {
        childNodeEl.classList.add('sliding');
        childNodeEl.classList.remove('slide-up');
      });
      if (childNodeElements[0]) {
        waitForTransition(childNodeElements[0], function (transitionEvent: NodeAction) {
          transitionEvent.node = toggleBtnEl.parentElement;
          transitionEvent.vNodes = childNodeElements;
          orgChart.expandVNodesEnd(transitionEvent);
        });
      }
    } else {
      descendantNodeElements.forEach(function (descendantNodeEl) {
        descendantNodeEl.classList.add('sliding', 'slide-up');
      });
      if (descendantNodeElements[0]) {
        waitForTransition(descendantNodeElements[0], function (transitionEvent: NodeAction) {
          transitionEvent.node = toggleBtnEl.parentElement;
          transitionEvent.vNodes = descendantNodeElements;
          orgChart.collapseVNodesEnd(transitionEvent);
        });
      }
      descendantNodeElements.forEach(function (this: ActiveChart, descendantNodeEl) {
        findAll(descendantNodeEl, '.toggleBtn').forEach(function (this: ActiveChart, nestedToggleBtnEl) {
          nestedToggleBtnEl.classList.remove(this.options.icons.collapsed, this.options.icons.expanded);
        }, this);
      }, this);
    }
  },
  //
} satisfies ThisType<ActiveChart>;
