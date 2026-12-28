import type OrgChart = require('../orgchart');
import { applyPatch } from '../core/Changes';
import type { ActiveChart, NodeOperations, RuntimeChart } from '../core/ChartState';
import { ChartConstructor } from '../core/Controller';
import {
  childrenOf, findAll, getChildNodesContainer, getElement, getState, isHtmlElement, renderFieldText,
  setState, templateParts, waitForTransition
} from '../core/Elements';
import type { NodeAction } from '../core/Options';
import { toggleDomFamily } from './DOMControls';
import { missingId } from '../models/Hierarchy';
import { isFamilySource } from '../models/TreeData';
import { collectHierarchy, requireTree } from '../core/TreeAdapter';
import { styleCard } from './CardStyle';
import { describeCard, describeTemplate } from './Drawing';
import { setGraphCollapsed } from './DOMGraph';

export function prepareDomCard(chart: RuntimeChart, id: OrgChart.Id, draft: OrgChart.NodeData, patch: OrgChart.NodePatch) {
  const node = renderedNode(chart, id);
  if (!node) throw new RangeError(`Node ID not found: ${id}`);
  const opts = chart.options;
  const { colors, title: titleText, content: contentText } = describeCard(draft, opts);
  const fragment = opts.nodeTemplate ? node.ownerDocument.createElement('template') : undefined;
  if (fragment && opts.nodeTemplate) fragment.innerHTML = describeTemplate(draft, opts.nodeTemplate).html;
  return () => {
    const keys = Object.keys(patch);
    const updates = patch;
    if (fragment) {
      // Only replace the roots supplied by the template, never controls or nested compact nodes.
      const parts = templateParts.get(node) || [];
      const nextParts = Array.from(fragment.content.childNodes);
      node.insertBefore(fragment.content, parts.find(part => part.parentNode === node) || node.firstChild);
      parts.forEach(part => { if (part.parentNode === node) part.remove(); });
      templateParts.set(node, nextParts);
    } else {
      if (keys.includes(opts.nodeTitle)) {
        const title = node.querySelector(':scope > .title');
        if (title) renderFieldText(title, titleText);
      }
      if (opts.nodeContent !== undefined && keys.includes(opts.nodeContent)) {
        const content = node.querySelector(':scope > .content');
        if (content) renderFieldText(content, contentText);
      }
    }
    applyPatch(getState(node, 'nodeData'), updates);
    if (opts.nodeStyle) styleCard(node, colors);
    return node;
  };
}

export const domNodes: NodeOperations & ThisType<ActiveChart> = {
  getHierarchy: function (includeNodeData = false) {
    const chartElement = this.chart;
    let nodeElements;

    includeNodeData = (includeNodeData !== null && includeNodeData !== undefined) ? includeNodeData : false;
    if (!chartElement) {
      return 'Error: orgchart does not exist'
    } else {
      nodeElements = chartElement ? findAll(chartElement, '.node') : [];
      if (!nodeElements.length) {
        return 'Error: nodes do not exist'
      } else {
        if (nodeElements.some(function (nodeEl) { return !nodeEl.id; })) {
          return missingId;
        }
      }
    }
    const datasource = getState(chartElement, 'datasource');
    if (Array.isArray(datasource)) {
      const exportFamily = (groups: OrgChart.NodeData[][]): OrgChart.HierarchyNode<Record<string, unknown>>[][] =>
        groups.map(group =>
          group.map(data => {
            const node = this.nodeIndex.get(data);
            if (!node) throw new Error('Missing rendered family member');
            const result: Record<string, unknown> & { id: string } = {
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
  getNodeState: function (nodeEl: HTMLElement | OrgChart.Id, relation?: OrgChart.Relation | 'self') {
    const nodeElement = renderedNode(this, nodeEl);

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
    } else if (relation === 'children') {
      const childElements = this.getChildren(nodeElement);
      const childContainer = getChildNodesContainer(nodeElement);
      return {
        exist: childElements.length > 0 || !!childContainer,
        visible: childElements.length > 0
          ? childElements.some(function (this: RuntimeChart, childElement: HTMLElement) { return this.getNodeState(childElement).visible; }, this)
          : !!childContainer && !childContainer.closest('.hidden') && this.getNodeState(nodeElement).visible
      };
    } else if (relation === 'siblings') {
      const view = this.tree?.groupsView;
      if (view && (typeof nodeEl !== 'object' || this.options.toggleSiblingsResp)) {
        const groups = view.peers(getState(nodeElement, 'sourceData'));
        return { exist: !!groups.length, visible: !!groups.length && groups.every(group => {
          const peer = this.nodeIndex.get(group[0]);
          return !!peer && !peer.closest('.hidden');
        }) };
      }
      const siblingElements = this.getSiblings(nodeElement);
      return {
        exist: siblingElements.length > 0,
        visible: siblingElements.length > 0
          && siblingElements.every(function (this: RuntimeChart, siblingElement: HTMLElement) { return this.getNodeState(siblingElement).visible; }, this)
      };
    }
    const collapsedCompactAncestor = nodeElement.parentElement
      ? nodeElement.parentElement.closest('.node.compact:not(.looseMode)') : null;
    return { exist: true, visible: !nodeElement.closest('.hidden') && !collapsedCompactAncestor };
  },
  hideParent: function (nodeEl: HTMLElement | OrgChart.Id) {
    if (this.tree?.family) return toggleDomFamily(this, nodeEl, 'parent', true);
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
    if (!parentEl) return;
    if (this.getNodeState(parentEl).visible) {
      parentEl.classList.add('sliding', 'slide-down');
      waitForTransition(parentEl, function (event: NodeAction) {
        event.animatedNode = parentEl;
          event.parent = parentEl;
        ChartConstructor.prototype.hideParentEnd(event);
      });
    }

    if (this.getNodeState(parentEl, 'parent').visible) {
      this.hideParent(parentEl);
    }
  },
  showParent: function (nodeEl: HTMLElement | OrgChart.Id) {
    if (this.tree?.family) return toggleDomFamily(this, nodeEl, 'parent', false);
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
      waitForTransition(parentEl, function (event: NodeAction) {
        event.animatedNode = parentEl;
        event.node = nodeElement;
        orgChart.showParentEnd(event);
      });
    }
  },
  hideChildren: function (nodeEl: HTMLElement | OrgChart.Id) {
    const nodeElement = renderedNode(this, nodeEl);
    if (this.graph && nodeElement) { setGraphCollapsed(this, nodeElement, true); return; }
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
    animatedNodeElements = findAll(lowerLevelElement, '.node').filter(function (this: ActiveChart, visibleNodeEl, index) {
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
      animatedNodeElements.forEach(function (this: ActiveChart, animatedNodeEl) {
        findAll(animatedNodeEl, '.' + this.options.icons.expanded).forEach(function (this: ActiveChart, expandedIconEl) {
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
      waitForTransition(animatedNodeElements[0], function (event: NodeAction) {
        event.node = nodeElement;
        event.animatedNodes = animatedNodeElements;
        orgChart.hideChildrenEnd(event);
      });
    }
  },
  showChildren: function (nodeEl: HTMLElement | OrgChart.Id) {
    const nodeElement = renderedNode(this, nodeEl);
    if (this.graph && nodeElement) { setGraphCollapsed(this, nodeElement, false); return; }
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
      ? findAll(levelsElement, '.node').filter(function (this: ActiveChart, visibleNodeEl, index) {
          return this.isVisibleNode(index, visibleNodeEl);
        }, this)
      : this.getChildren(nodeElement).filter(function (this: ActiveChart, visibleNodeEl: HTMLElement, index: number) {
          return this.isVisibleNode(index, visibleNodeEl);
        }, this);
    if (!isVerticalDesc) {
      animatedNodeElements.forEach(function (animatedNodeEl: HTMLElement) {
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
    animatedNodeElements.forEach(function (animatedNodeEl: HTMLElement) {
      animatedNodeEl.classList.add('sliding');
      animatedNodeEl.classList.remove('slide-up');
    });
    if (animatedNodeElements[0]) {
      waitForTransition(animatedNodeElements[0], function (event: NodeAction) {
        event.node = nodeElement;
        event.animatedNodes = animatedNodeElements;
        orgChart.showChildrenEnd(event);
      });
    }
  },
  hideSiblings: function (nodeEl: HTMLElement | OrgChart.Id, direction?: 'left' | 'right') {
    if (this.tree?.family && (typeof nodeEl !== 'object' || this.options.toggleSiblingsResp)) {
      return toggleDomFamily(this, nodeEl, 'siblings', true, direction);
    }
    requireTree(this);
    const orgChart = this;
    const nodeElement = renderedNode(this, nodeEl);
    let chartElement;
    let nodeContainerElement;
    let siblingContainerElements: Element[] = [];
    let animatedNodeElements: HTMLElement[] = [];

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
          animatedNodeElements = animatedNodeElements.concat(
            findAll(currentPreviousSiblingElement, '.node').filter(function (this: ActiveChart, visibleNodeEl, index) {
              return this.isVisibleNode(index, visibleNodeEl);
            }, this)
          );
          currentPreviousSiblingElement = currentPreviousSiblingElement.previousElementSibling;
        }
        animatedNodeElements.forEach(function (animatedNodeEl) {
          animatedNodeEl.classList.add('sliding', 'slide-right');
        });
      } else {
        let currentNextSiblingElement = nodeContainerElement.nextElementSibling;

        nodeContainerElement.classList.add('right-sibs');
        siblingContainerElements.forEach(function (siblingContainerEl) {
          if (siblingContainerEl.classList.contains('isSiblingsCollapsed')) {
            siblingContainerEl.classList.remove('isSiblingsCollapsed', 'right-sibs');
          }
        });

        while (currentNextSiblingElement) {
          currentNextSiblingElement.classList.add('isCollapsedSibling', 'isChildrenCollapsed');
          animatedNodeElements = animatedNodeElements.concat(
            findAll(currentNextSiblingElement, '.node').filter(function (this: ActiveChart, visibleNodeEl, index) {
              return this.isVisibleNode(index, visibleNodeEl);
            }, this)
          );
          currentNextSiblingElement = currentNextSiblingElement.nextElementSibling;
        }
        animatedNodeElements.forEach(function (animatedNodeEl) {
          animatedNodeEl.classList.add('sliding', 'slide-left');
        });
      }
    } else {
      siblingContainerElements.forEach(function (this: ActiveChart, siblingContainerEl) {
        const siblingAnimatedNodeElements = findAll(siblingContainerEl, '.node').filter(function (this: ActiveChart, visibleNodeEl, index) {
          return this.isVisibleNode(index, visibleNodeEl);
        }, this);

        siblingContainerEl.classList.add('isCollapsedSibling', 'isChildrenCollapsed');
        animatedNodeElements = animatedNodeElements.concat(siblingAnimatedNodeElements);
        siblingAnimatedNodeElements.forEach(function (animatedNodeEl) {
          animatedNodeEl.classList.add('sliding');
          if (siblingContainerEl.compareDocumentPosition(nodeContainerElement) & Node.DOCUMENT_POSITION_FOLLOWING) {
            animatedNodeEl.classList.add('slide-right');
          } else {
            animatedNodeEl.classList.add('slide-left');
          }
        });
      }, this);
    }

    const siblingNodeElements = this.getSiblings(nodeElement).filter(function (siblingNodeEl: HTMLElement) {
      const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
      return siblingNodeEl.parentElement === nodeContainerElement
        && orgChart.getNodeState(siblingNodeEl).visible
        && (!direction || (direction === 'left' ? isPrevious : !isPrevious));
    });
    siblingNodeElements.forEach(function (siblingNodeEl: HTMLElement) {
      const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
      siblingNodeEl.classList.add('sliding', isPrevious ? 'slide-right' : 'slide-left');
    });
    animatedNodeElements = animatedNodeElements.concat(siblingNodeElements);

    if (animatedNodeElements[0]) {
      waitForTransition(animatedNodeElements[0], function (event: NodeAction) {
        event.node = nodeElement;
        event.nodeContainer = nodeContainerElement;
        event.direction = direction;
        event.animatedNodes = animatedNodeElements;
        event.siblingNodes = siblingNodeElements;
        orgChart.hideSiblingsEnd(event);
      });
    }
  },
  showSiblings: function (nodeEl: HTMLElement | OrgChart.Id, direction?: 'left' | 'right') {
    if (this.tree?.family && (typeof nodeEl !== 'object' || this.options.toggleSiblingsResp)) {
      return toggleDomFamily(this, nodeEl, 'siblings', false, direction);
    }
    requireTree(this);
    const orgChart = this;
    const nodeElement = renderedNode(this, nodeEl);
    let nodeContainerElement;
    let siblingElements: Element[] = [];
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
      } else {
        let currentNextSiblingElement = nodeContainerElement.nextElementSibling;
        while (currentNextSiblingElement) {
          currentNextSiblingElement.classList.remove('hidden');
          siblingElements.push(currentNextSiblingElement);
          currentNextSiblingElement = currentNextSiblingElement.nextElementSibling;
        }
      }
    } else {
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
      if (!Array.from<string>(nodeContainerElement.classList).some(function (className) { return className.indexOf('-sibs') > -1; })) {
        nodeContainerElement.classList.remove('isSiblingsCollapsed');
      }
      siblingElements.forEach(function (siblingEl) {
        siblingEl.classList.remove('isCollapsedSibling', direction + '-sibs');
      });
    } else {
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
        waitForTransition(upperLevelElement, function (event: NodeAction) {
          event.animatedNode = upperLevelElement;
          orgChart.showRelatedParentEnd(event);
        });
      }
    }
    // lastly, show the sibling nodes with animation
    const siblingNodeElements = this.getSiblings(nodeElement).filter(function (siblingNodeEl: HTMLElement) {
      const isPrevious = !!(siblingNodeEl.compareDocumentPosition(nodeElement) & Node.DOCUMENT_POSITION_FOLLOWING);
      return siblingNodeEl.parentElement === nodeContainerElement
        && (!direction || (direction === 'left' ? isPrevious : !isPrevious));
    });
    siblingNodeElements.forEach(function (siblingNodeEl: HTMLElement) {
      siblingNodeEl.classList.remove('hidden');
    });
    visibleNodeElements = siblingElements.flatMap(function (siblingEl) {
      return findAll(siblingEl, '.node');
    }, this).filter(function (this: ActiveChart, visibleNodeEl, index) {
      return this.isVisibleNode(index, visibleNodeEl);
    }, this).concat(siblingNodeElements);
    this.repaint(visibleNodeElements[0]);
    visibleNodeElements.forEach(function (visibleNodeEl) {
      visibleNodeEl.classList.add('sliding');
      visibleNodeEl.classList.remove('slide-left', 'slide-right');
    });
    if (visibleNodeElements[0]) {
      waitForTransition(visibleNodeElements[0], function (event: NodeAction) {
        event.node = nodeElement;
        event.visibleNodes = visibleNodeElements;
        orgChart.showSiblingsEnd(event);
      });
    }
  },
};

export function renderedNode(owner: RuntimeChart, target: HTMLElement | OrgChart.Id) {
  if (typeof target !== 'string' && typeof target !== 'number') return getElement(target);
  const chart = owner.chart;
  if (!chart) return null;
  const domId = String(target);
  const ownsNode = (el: HTMLElement | null): el is HTMLElement => !!el && el.id === domId
    && chart.contains(el) && owner.nodeIndex.get(getState(el, 'sourceData')) === el;
  const candidate = chart.ownerDocument.getElementById(domId);
  // The document lookup can hit another chart with the same ID, or miss a detached chart.
  return ownsNode(candidate) ? candidate : findAll(chart, '.node[id]').find(ownsNode) ?? null;
}
