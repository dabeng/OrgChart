import type { RuntimeChart } from '../core/ChartState';
import { isHtmlElement } from '../core/Elements';

export const clipboardItem = ':is(.graph-stage > .node, .oc-text-layer > .oc-text-box)';

const noteElements = new WeakMap<RuntimeChart, Map<number, HTMLElement>>();

export function registerNote(chart: RuntimeChart, note: HTMLElement) {
  let elements = noteElements.get(chart);
  if (!elements) noteElements.set(chart, elements = new Map());
  elements.set(chart.interaction.noteKey(note), note);
}

export function forgetNote(chart: RuntimeChart, note: HTMLElement) {
  const key = chart.interaction.noteKey(note);
  chart.interaction.markNote(note, false);
  noteElements.get(chart)?.delete(key);
}

export function releaseNotes(chart: RuntimeChart) {
  noteElements.delete(chart);
  chart.interaction.clearNotes();
}

export function markSelection(chart: RuntimeChart, element: HTMLElement, selected: boolean) {
  if (element.classList.contains('oc-text-box')) {
    chart.interaction.markNote(element, selected);
  } else {
    const node = chart.graph?.byId.get(element.id)?.data;
    if (node && chart.nodeIndex.get(node) === element) chart.interaction.markGraph(node, selected);
  }
  element.classList.toggle('selected', selected);
}

// Import only externally changed cards. takeRecords also covers class writes and reads in one JS turn.
export function observeLegacySelection(chart: RuntimeChart, root: HTMLElement) {
  const state = chart.interaction;
  const Observer = root.ownerDocument.defaultView?.MutationObserver;
  if (!Observer || !chart.graph) return;
  function ingest(records: MutationRecord[]) {
    for (const { target, oldValue } of records) {
      if (!isHtmlElement(target) || !root.contains(target)) continue;
      const selected = target.classList.contains('selected');
      if (selected === (oldValue ?? '').split(/\s+/).includes('selected') || !target.matches(clipboardItem)) continue;
      if (target.classList.contains('oc-text-box')) {
        state.markNote(target, selected);
      } else {
        const node = chart.graph?.byId.get(target.id)?.data;
        if (!node || chart.nodeIndex.get(node) !== target) continue;
        state.markGraph(node, selected);
        if (chart.options.enhancedInteractions) {
          target.setAttribute('aria-selected', String(state.isSelected(target.id, chart.options.nodeId, node)));
        }
      }
    }
  }
  const observer = new Observer(ingest);
  observer.observe(root, { attributes: true, subtree: true, attributeOldValue: true, attributeFilter: ['class'] });
  state.connectLegacy(() => ingest(observer.takeRecords()));
  return () => {
    observer.disconnect();
    state.connectLegacy();
  };
}

export function graphSelection(chart: RuntimeChart, root: HTMLElement) {
  const state = chart.interaction;
  const selected = state.selection();
  const items: HTMLElement[] = [];
  for (const node of state.graphNodes) {
    const card = chart.nodeIndex.get(node);
    if (card && root.contains(card) && !card.classList.contains('hidden')) items.push(card);
  }
  for (const key of state.notes) {
    const box = noteElements.get(chart)?.get(key);
    if (box && root.contains(box) && !box.classList.contains('hidden')) items.push(box);
  }
  const focus = state.focus ?? selected;
  if (!items.length && focus) {
    const active = chart.nodeIndex.get(focus);
    if (active && root.contains(active) && !active.classList.contains('hidden')) items.push(active);
  }
  return items;
}
