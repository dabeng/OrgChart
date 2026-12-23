import type OrgChart = require('../orgchart');
import { type RuntimeChart } from '../core/ChartState';
import { type ResolvedOptions } from '../core/Options';
import { familyColumns } from '../models/LayoutRules';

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
