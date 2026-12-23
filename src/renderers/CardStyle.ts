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

export function styleCard(node: HTMLElement, colors: OrgChart.NodeStyle | undefined) {
  for (const [key, value] of Object.entries({
    hover: colors?.hoverColor, selected: colors?.selectedColor, match: colors?.matchColor
  })) node.style.setProperty(`--oc-custom-${key}`, value ?? '');
  for (const face of node.querySelectorAll<HTMLElement>(':scope > .node-surface, :scope > .title, :scope > .content')) {
    face.style.fontFamily = colors?.fontFamily ?? '';
    face.style.fontWeight = String(colors?.fontWeight ?? '');
    face.style.fontSize = colors?.fontSize ? `${colors.fontSize}px` : '';
    face.style.borderRadius = colors?.borderRadius !== undefined ? `${colors.borderRadius}px` : '';
    face.style.outline = colors?.borderWidth || colors?.borderColor ?
      `${colors.borderWidth ?? 1}px solid ${colors.borderColor ?? 'var(--oc-line-color)'}` : '';
    face.style.boxShadow = colors?.shadowBlur !== undefined || colors?.shadowColor ?
      `0 2px ${colors.shadowBlur ?? 3}px ${colors.shadowColor ?? 'rgba(0,0,0,.2)'}` : '';
    face.classList.toggle('oc-card-background', !!colors?.backgroundColor);
    face.style.setProperty('--oc-card-background', colors?.backgroundColor ?? '');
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
    if (colors?.statusColor) {
      const dot = node.ownerDocument.createElement('span');
      dot.className = 'oc-card-status';
      dot.style.backgroundColor = colors.statusColor;
      face.prepend(dot);
    }
    if (colors?.badge) {
      const badge = node.ownerDocument.createElement('span');
      badge.className = 'oc-card-badge';
      badge.textContent = colors.badge;
      if (colors.badgeColor) badge.style.backgroundColor = colors.badgeColor;
      if (colors.badgeTextColor) badge.style.color = colors.badgeTextColor;
      face.prepend(badge);
    }
  }
}
