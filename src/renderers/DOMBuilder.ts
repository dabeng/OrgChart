import type OrgChart = require('../orgchart');
import { type ActiveChart } from '../core/ChartState';
import {
  childrenOf, forEachValue, getDocument, getElement, getState, renderFieldText, setState,
  templateParts
} from '../core/Elements';
import { mergeObjects, type Branches } from '../core/Options';
import { snapshotOf } from '../models/Hierarchy';
import { compactColumns, usesCompactLayout } from '../models/LayoutRules';
import { isFamilySource } from '../models/TreeData';
import { cardStyle, styleCard } from './CardStyle';
import { placeFamilyGroups } from './DOMFamily';

export const renderingMethods = {
  createNode: function (data: OrgChart.NodeData, markup?: string) {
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
    const titleMarkupParts: string[] = [];
    const contentMarkupParts: string[] = [];
    const nodeMarkupParts: string[] = [];
    const shouldAddParentSymbol = !!(data.children && data.children.length);
    const hasNodeId = !!data[opts.nodeId] || data[opts.nodeId] === 0;

    if (opts.renderer !== 'canvas' && data.children && hasNodeId) {
      data.children.flat().forEach(function (child) {
        Object.assign(child, { parentId: data[opts.nodeId] });
      });
    }

    if (shouldAddParentSymbol) {
      titleMarkupParts.push(`<i class="${opts.icons.theme} ${opts.icons.parentNode} parentNodeSymbol"></i>`);
    }

    if (opts.nodeTemplate) {
      nodeMarkupParts.push(markup ?? opts.nodeTemplate(data));
    } else {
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
    if (opts.nodeTemplate) templateParts.set(nodeElement, Array.from(nodeElement.childNodes));
    const surface = nodeElement.appendChild(getDocument().createElement('span'));
    surface.className = 'node-surface';
    surface.setAttribute('aria-hidden', 'true');
    if (!opts.nodeTemplate) {
      const title = nodeElement.querySelector(':scope > .title');
      if (!title) throw new Error('Default node template is missing its title');
      renderFieldText(title, data[opts.nodeTitle]);
      if (typeof opts.nodeContent !== 'undefined') {
        const content = nodeElement.querySelector(':scope > .content');
        if (!content) throw new Error('Default node template is missing its content');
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
    if (opts.nodeStyle) styleCard(nodeElement, cardStyle(opts.nodeStyle(snapshotOf(data))));
    if (opts.createNode) {
      opts.createNode(nodeElement, data);
    }

    return nodeElement;
  },
  // Construct the inferior nodes within a hierarchy
  buildInferiorNodes: function (hierarchyEl: Element | null, nodeEl: HTMLElement | null, data: OrgChart.NodeData, level: number) {
    const orgChart = this;
    const opts = this.options;
    const hierarchyElement = getElement(hierarchyEl);
    const nodeElement = getElement(nodeEl);
    const isHidden = (this.tree ?? this.domFamily)?.isClosed(data, level) ?? (level + 1 > opts.visibleLevel || data.collapsed);
    const isCompactLayout = usesCompactLayout(data, opts, level);
    let nodesLayerElement: HTMLUListElement | undefined;

    if (!hierarchyElement || !data.children) {
      return;
    }

    data.children.flat().forEach(function (child) {
      if (data.hybrid || data.vertical) {
        child.vertical = true;
      } else if (data.compact && child.children) {
        child.compact = true;
      } else if (data.compact) {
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
          if (!this.domFamily) nodesLayerElement.classList.add('vertical');
      }
      if (this.domFamily) nodesLayerElement.classList.add('family-stack');
      hierarchyElement.appendChild(nodesLayerElement);
    } else if (isCompactLayout) {
      if (nodeElement && nodeElement.classList) {
        nodeElement.classList.add('compact');
        if ((this.tree ?? this.domFamily)?.collapsed.get(data) === false) nodeElement.classList.add('looseMode');
      }
      if (Array.isArray(data.children[0])) {
        nodesLayerElement = getDocument().createElement('ul');
        nodesLayerElement.className = 'nodes compact-family';
        if (this.domFamily?.collapsed.get(data) !== false) nodesLayerElement.classList.add('hidden');
        nodesLayerElement.style.setProperty('--compact-columns', String(Math.ceil(Math.sqrt(data.children.length))));
        hierarchyElement.appendChild(nodesLayerElement);
      }
    } else {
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
      forEachValue(data.children, function() {
        forEachValue(this, function () { this.level = level + 1; });
      });
      this.buildHierarchy(nodesLayerElement, data.children); // 构造子一层的夫妻组合（每个组合可能有多妻多夫情况）
      if (!isHidden && level + 1 > opts.visibleLevel) {
        for (const group of data.children) for (const member of group) {
          orgChart.nodeIndex.get(member)?.classList.remove('slide-up');
        }
      }
      if (nodesLayerElement?.matches('.compact-family, .family-stack')) {
        placeFamilyGroups(this, nodesLayerElement, data.children);
      }
    } else {
      forEachValue(data.children, function () {
        this.level = level + 1;
        if (isCompactLayout) {
          orgChart.buildHierarchy(nodeElement, this);
        } else {
          const nodeCellElement = getDocument().createElement('li');

          nodeCellElement.className = 'hierarchy';
          if (!nodesLayerElement) throw new Error('Missing child hierarchy container');
          nodesLayerElement.appendChild(nodeCellElement);
          orgChart.buildHierarchy(nodeCellElement, this);
          if (!isHidden && level + 1 > opts.visibleLevel) orgChart.nodeIndex.get(this)?.classList.remove('slide-up');
        }
      });
    }
  },
  // recursively build the tree
  buildHierarchy: function (hierarchyEl: Element | null | undefined, data: OrgChart.NodeData | Branches) {
    const orgChart = this;
    const hierarchyElement = getElement(hierarchyEl);
    let level = 0;
    let nodeCollection;
    let nodeElement: HTMLElement | null = null;

    if (!hierarchyElement || (Array.isArray(data) && !isFamilySource(data))) {
      return;
    }

    const dataLevel = Array.isArray(data) ? data[0]?.[0]?.level : data.level;
    if (typeof dataLevel === 'number' && dataLevel) {
      level = dataLevel;
    } else {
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
      } else {
        data.level = level;
      }
    }
    // Construct the single node in OrgChart or the multiple nodes in family tree
    if (Array.isArray(data)) { // 处理family tree的情况
      forEachValue(data, function () { // 构造一个家庭的hierarchy
        const familyNodes = this;
        forEachValue(this, function (i: number) { // 构造一个夫/妻节点
          let spouseNodeElement;
          let wrapperElement;

          const memberNode: HTMLElement = orgChart.createNode(this);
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
          } else {
            // if there are more than two persons in a marriage, every node will be included in a single hierarchy
            wrapperElement = getDocument().createElement('li');
            wrapperElement.className = `hierarchy${familyNodes.length > 1 ? ' spouse' : ''}${familyNodes.length === 2 ? ' couple' : ''}${!!this.outsider === false && familyNodes.length > 2  ? ' insider' : ''}`;

            //在family tree中，一个多妻/多夫组合里，本姓人只有一个，外姓人可能有多个，我们通过水平的连线来表示他们是一家子
            if (i === 0) {
              wrapperElement.style.setProperty('--ft-width', '50%');
              wrapperElement.style.setProperty('--ft-left-offset', '50%');
            } else if (i > 0 && i < familyNodes.length - 1) {
              wrapperElement.style.setProperty('--ft-width', '100%');
              wrapperElement.style.setProperty('--ft-left-offset', '0px');
            } else {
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
    } else {
      if (Object.keys(data).some(function (key) { return key !== 'children' && key !== 'level'; })) {
        const createdNode: HTMLElement = this.createNode(data);
        nodeElement = createdNode;
        hierarchyElement.appendChild(createdNode);
      }
      if (data.children && data.children.length) {
        this.buildInferiorNodes(hierarchyElement, nodeElement || null, data, level);
      }
    }
  },
  // build the child nodes of specific node
  buildChildNode: function (appendToEl: Element | null, data: Branches) {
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

    forEachValue<OrgChart.NodeData | OrgChart.NodeData[]>(data, function () {
      const childHierarchyElement = getDocument().createElement('li');

      childHierarchyElement.className = 'hierarchy';
      existingChildNodesElement.appendChild(childHierarchyElement);
      orgChart.buildHierarchy(childHierarchyElement, this);
    });
  },
  // build the parent node of specific node
  buildParentNode: function (currentRootEl: HTMLElement, data: OrgChart.NodeData) {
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
  // build the sibling nodes of specific node
  buildSiblingNode: function (nodeChartEl: Element | null, data: OrgChart.NodeData | Branches) {
    const nodeChartElement = getElement(nodeChartEl);
    let nodeChartParentElement;
    let newSiblingCount;
    let existingSiblingCount;
    let siblingCount;
    let insertPosition;
    let ancestorNodesElement;
    let parentHierarchyElement;
    let newSiblingContainerElement;
    let newSiblingHierarchyElements: Element[];
    let existingHierarchyElements;
    let newParentHierarchyElement;
    let newParentChildrenContainerElement;
    let insertAnchorElement;
    const removeIfEmpty = function (containerElement: Element | null) {
      if (containerElement && !containerElement.children.length) {
        containerElement.remove();
      }
    };
    const getHierarchyChildren = function (containerElement: Element | null) {
      return containerElement
        ? childrenOf(containerElement).filter(function (childEl) {
            return childEl.classList && childEl.classList.contains('hierarchy');
          })
        : [];
    };
    const getLastNodesChild = function (containerElement: Element | null) {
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
      if (Array.isArray(data)) this.buildChildNode(parentHierarchyElement, data);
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
      } else if (newSiblingContainerElement !== nodeChartParentElement) {
        insertAnchorElement = newSiblingHierarchyElements[insertPosition] || null;
        if (insertAnchorElement && insertAnchorElement.parentElement) {
          insertAnchorElement.parentElement.insertBefore(nodeChartElement, insertAnchorElement.nextSibling);
        }
        removeIfEmpty(nodeChartParentElement);
      }
    } else { // build the sibling nodes and parent node for the specific ndoe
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
} satisfies ThisType<ActiveChart>;
