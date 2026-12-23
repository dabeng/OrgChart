import type OrgChart = require('../orgchart');

export function compactColumns(count: number) {
  return Math.floor(Math.sqrt(count + 1));
}

export function usesCompactLayout(data: OrgChart.NodeData, options: Pick<OrgChart.ChartOptions, "verticalLevel">, level: number, compact = !!data.compact) {
  return compact && !data.hybrid && !data.vertical
    && !(options.verticalLevel && level + 1 >= options.verticalLevel);
}

export function familyColumns(count: number, vertical: boolean, compact: boolean) {
  return vertical ? 1 : compact ? Math.ceil(Math.sqrt(count)) : count;
}
