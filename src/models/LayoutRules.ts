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

export function compactRule(options: Pick<OrgChart.ChartOptions, 'compact' | 'verticalLevel'> & { nodeId: string }) {
  return (node: OrgChart.NodeData, level: number, inherited: boolean, parent?: OrgChart.NodeData) => {
    if (!node.children?.length) return false;
    const enabled = inherited || !!node.compact || options.compact === true ||
      (typeof options.compact === 'function' && options.compact({ ...node, level, parentId: parent?.[options.nodeId] }));
    return usesCompactLayout(node, options, level, enabled);
  };
}
