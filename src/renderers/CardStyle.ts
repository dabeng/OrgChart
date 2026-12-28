import type OrgChart = require('../orgchart');

export function cardStyle(colors: OrgChart.NodeStyle | undefined) {
  if (colors) for (const key of ['borderWidth', 'borderRadius', 'shadowBlur', 'fontSize'] as const) {
    const n = colors[key];
    if (n !== undefined && (!Number.isFinite(n) || n < 0 || (key === 'fontSize' && !n))) throw new RangeError(`Invalid ${key}`);
  }
  if (colors?.avatarSize !== undefined && (!Number.isFinite(colors.avatarSize) || colors.avatarSize <= 0)) {
    throw new RangeError('avatarSize must be a positive finite number');
  }
  if (colors?.avatarRadius !== undefined && (!Number.isFinite(colors.avatarRadius) || colors.avatarRadius < 0)) {
    throw new RangeError('avatarRadius must be a nonnegative finite number');
  }
  return colors;
}

export function describeSurface(colors?: OrgChart.NodeStyle, active = false, selected = false) {
  return {
    kind: 'surface' as const,
    fill: selected ? colors?.selectedColor : active ? colors?.hoverColor : colors?.backgroundColor,
    radius: colors?.borderRadius, stroke: colors?.borderColor,
    width: colors?.borderWidth ?? (colors?.borderColor ? 1 : undefined),
    shadow: colors?.shadowColor, blur: colors?.shadowBlur ?? (active ? 8 : 3), offset: active ? 4 : 2
  };
}

export function decorations(colors?: OrgChart.NodeStyle, office?: string) {
  const value = colors?.badge || office;
  return {
    status: colors?.statusColor ? { kind: 'status' as const, color: colors.statusColor } : undefined,
    badge: value ? { kind: 'badge' as const, value, fill: colors?.badgeColor, color: colors?.badgeTextColor } : undefined
  };
}

export function styleCard(node: HTMLElement, colors: OrgChart.NodeStyle | undefined) {
  const surface = describeSurface(colors);
  for (const [key, value] of Object.entries({
    hover: colors?.hoverColor, selected: colors?.selectedColor, match: colors?.matchColor
  })) node.style.setProperty(`--oc-custom-${key}`, value ?? '');
  for (const face of node.querySelectorAll<HTMLElement>(':scope > .node-surface, :scope > .title, :scope > .content')) {
    face.style.fontFamily = colors?.fontFamily ?? '';
    face.style.fontWeight = String(colors?.fontWeight ?? '');
    face.style.fontSize = colors?.fontSize ? `${colors.fontSize}px` : '';
    face.style.borderRadius = surface.radius !== undefined ? `${surface.radius}px` : '';
    face.style.outline = surface.width || surface.stroke ?
      `${surface.width}px solid ${surface.stroke ?? 'var(--oc-line-color)'}` : '';
    face.style.boxShadow = colors?.shadowBlur !== undefined || colors?.shadowColor ?
      `0 ${surface.offset}px ${surface.blur}px ${surface.shadow ?? 'rgba(0,0,0,.2)'}` : '';
    face.classList.toggle('oc-card-background', !!surface.fill);
    face.style.setProperty('--oc-card-background', surface.fill ?? '');
    face.style.setProperty('--oc-node-color', colors?.color ?? '');
    face.style.setProperty('--oc-node-content-color', colors?.contentColor ?? '');
    if (colors?.textAlign || face.style.getPropertyValue('--oc-card-align')) {
      face.classList.toggle('oc-card-aligned', !!colors?.textAlign);
      face.style.setProperty('--oc-card-align', colors?.textAlign ?? '');
    }
    if (!face.classList.contains('title')) continue;
    face.classList.toggle('oc-card-avatar', colors?.avatarSize !== undefined || colors?.avatarRadius !== undefined);
    face.querySelectorAll(':scope > .oc-card-badge, :scope > .oc-card-status').forEach(el => el.remove());
    face.style.setProperty('--oc-avatar-size', colors?.avatarSize === undefined ? '' : `${colors.avatarSize}px`);
    face.style.setProperty('--oc-avatar-radius', colors?.avatarRadius === undefined ? '' : `${colors.avatarRadius}px`);
    const parts = decorations(colors);
    if (parts.status) {
      const dot = node.ownerDocument.createElement('span');
      dot.className = 'oc-card-status';
      dot.style.backgroundColor = parts.status.color;
      face.prepend(dot);
    }
    if (parts.badge) {
      const badge = node.ownerDocument.createElement('span');
      badge.className = 'oc-card-badge';
      badge.textContent = parts.badge.value;
      if (parts.badge.fill) badge.style.backgroundColor = parts.badge.fill;
      if (parts.badge.color) badge.style.color = parts.badge.color;
      face.prepend(badge);
    }
  }
}
