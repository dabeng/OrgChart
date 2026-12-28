import type OrgChart = require('../orgchart');

export class InteractionState {
  private current?: OrgChart.NodeData;
  private readonly members = new Set<OrgChart.NodeData>();
  get selected() { return this.current; }
  get graphNodes(): ReadonlySet<OrgChart.NodeData> { return this.members; }
  select(node?: OrgChart.NodeData) { this.current = node; }
  markGraph(node: OrgChart.NodeData, selected: boolean) {
    if (selected) this.members.add(node);
    else this.members.delete(node);
  }
  isSelected(id: string, key: string, record?: OrgChart.NodeData) {
    const current = this.current?.[key];
    return !!this.picked?.has(id) || (current != null && String(current) === id) || (!!record && this.members.has(record));
  }
  private readonly selectedNotes = new Set<number>();
  get notes(): ReadonlySet<number> { return this.selectedNotes; }
  markNote(note: object, selected: boolean) {
    const key = this.noteKey(note);
    if (selected) this.selectedNotes.add(key);
    else this.selectedNotes.delete(key);
  }
  clearNotes() { this.selectedNotes.clear(); }
  private importLegacy?: () => void;
  focus?: OrgChart.NodeData;
  placementBlocked = false;

  connectLegacy(importChanges?: () => void) { this.importLegacy = importChanges; }

  graphIds(key: string) {
    this.importLegacy?.();
    return Array.from(this.graphNodes, node => String(node[key]));
  }

  selection() {
    this.importLegacy?.();
    return this.selected;
  }

  replaceGraph(nodes: OrgChart.NodeData[]) {
    this.importLegacy?.();
    const previous = [...this.graphNodes];
    this.members.clear();
    for (const node of nodes) this.members.add(node);
    return previous;
  }
  private readonly noteKeys = new WeakMap<object, number>();
  private nextNote = 0;

  noteKey(note: object) {
    let key = this.noteKeys.get(note);
    if (key === undefined) {
      key = this.nextNote++;
      this.noteKeys.set(note, key);
    }
    return key;
  }
  matches?: Set<string>;
  included?: Set<string>;
  picked?: Map<string, OrgChart.Id>;
  disposeNavigation?: () => void;
  stopAnimation?: () => void;

  detach() {
    this.placementBlocked = false;
    this.importLegacy = undefined;
    this.focus = undefined;
    this.current = undefined;
    this.members.clear();
    this.disposeNavigation?.();
    this.stopAnimation?.();
    this.disposeNavigation = this.stopAnimation = undefined;
  }

  reset() {
    this.clearNotes();
    this.included = this.matches = undefined;
    this.picked = undefined;
  }

  search(ids: OrgChart.Id[], included?: Set<string>) {
    const reflow = !!(included || this.included);
    this.matches = ids.length ? new Set(ids.map(String)) : undefined;
    this.included = included;
    return reflow;
  }

  prune(exists: (id: OrgChart.Id) => boolean) {
    if (!this.picked?.size) return false;
    const before = this.picked.size;
    for (const [key, id] of this.picked) if (!exists(id)) this.picked.delete(key);
    return before !== this.picked.size;
  }
}
