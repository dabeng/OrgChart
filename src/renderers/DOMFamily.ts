import type OrgChart = require('../orgchart');
import { type RuntimeChart } from '../core/ChartState';
import { type ResolvedOptions } from '../core/Options';
import { familyColumns } from '../models/LayoutRules';
import { findAll, getState } from '../core/Elements';
import { isFamilySource } from '../models/TreeData';

export function applyFamilyVisibility(chart: RuntimeChart) {
  const rows = chart.tree?.family, view = chart.tree?.groupsView;
  if (!chart.chart || !rows || !view) return;
  const { path, hiddenPeers } = view.visibility;
  for (const el of findAll(chart.chart, '.family-filtered')) el.classList.remove('hidden', 'family-filtered');
  for (const el of findAll(chart.chart, '.family-isolated')) el.classList.remove('isAncestorsCollapsed', 'family-isolated');
  function hide(el?: Element | null) {
    if (el && !el.classList.contains('hidden')) el.classList.add('hidden', 'family-filtered');
  }
  function visit(groups: OrgChart.NodeData[][], depth: number) {
    const owner = path[depth];
    for (const group of groups) {
      for (const member of group) {
        const card = chart.nodeIndex.get(member);
        const wrapper = card?.closest('.hierarchy');
        if (hiddenPeers.has(member) || (owner && !group.includes(owner))) {
          hide(wrapper);
          continue;
        }
        if (owner && depth < path.length - 1) {
          if (member !== owner && group.length !== 2) hide(wrapper);
          else hide(card);
          if (member !== owner) {
            if (wrapper) for (const layer of findAll(wrapper, ':scope > .nodes')) {
              if (getState(layer, 'parentData') === member) hide(layer);
            }
            continue;
          }
        } else if (owner) wrapper?.classList.add('isAncestorsCollapsed', 'family-isolated');
        if (member.children?.length && isFamilySource(member.children)) visit(member.children, depth + 1);
      }
    }
  }
  visit(rows, 0);
  for (const layer of findAll(chart.chart, '.nodes.family-stack, .nodes.compact-family')) {
    const children = getState(layer, 'parentData')?.children;
    if (children && isFamilySource(children)) placeFamilyGroups(chart, layer, children);
  }
  chart.refreshNodeControls();
  chart.scheduleMinimapUpdate(true);
}

// A couple shares one hierarchy element, while larger families have one per partner.
export function placeFamilyGroups(chart: RuntimeChart, layer: HTMLElement, groups: OrgChart.NodeData[][]) {
  const units = groups.map(group => {
    const wrappers = new Set<HTMLElement>();
    for (const member of group) {
      const wrapper = chart.nodeIndex.get(member)?.closest<HTMLElement>('.hierarchy');
      if (wrapper && !wrapper.classList.contains('hidden')) wrappers.add(wrapper);
    }
    return [...wrappers];
  }).filter(unit => unit.length);
  if (!units.length) return;
  const columns = familyColumns(units.length, layer.classList.contains('family-stack'), true);
  const tracks = Array<number>(columns).fill(1);
  units.forEach((unit, i) => { tracks[i % columns] = Math.max(tracks[i % columns], unit.length); });
  let count = 0;
  const starts = tracks.map(span => { const start = count + 1; count += span; return start; });
  layer.style.setProperty('--compact-columns', String(count));
  units.forEach((unit, i) => {
    const col = i % columns;
    unit.forEach((wrapper, j) => {
      wrapper.style.gridRow = String(Math.floor(i / columns) + 1);
      wrapper.style.gridColumn = `${starts[col] + j} / span ${j === unit.length - 1 ? tracks[col] - j : 1}`;
    });
  });
}

export function setSideArrow(control: Element, left: boolean, visible: boolean | undefined, icons: ResolvedOptions['icons']) {
  control.classList.toggle('hidden', visible === undefined);
  control.setAttribute('aria-expanded', String(!!visible));
  control.classList.toggle(icons.expandToRight, left === visible);
  control.classList.toggle(icons.collapseToLeft, left !== visible);
}
