import { positionGraphRanks, type GraphSlot } from './GraphGeometry';
import type { WorkerScheduler } from './WorkerScheduler';
import type { LayoutJobs, RankSlot } from './LayoutJob';

export function startGraphWorker(scheduler: WorkerScheduler, ranks: GraphSlot[][], width: number, current: () => boolean,
  done: (span?: number, error?: unknown) => void) {
  // Copy only the ordered adjacency graph. Vertex records can contain non-cloneable user data.
  const slots = new Map<GraphSlot, RankSlot>();
  const input = ranks.map(row => row.map(slot => {
    const copy: RankSlot = { rank: slot.rank, width: slot.vertex ? width : slot.width,
      height: 0, x: 0, up: [], down: [] };
    slots.set(slot, copy);
    return copy;
  }));
  for (const [slot, copy] of slots) {
    copy.up = slot.up.map(peer => slots.get(peer)!);
    copy.down = slot.down.map(peer => slots.get(peer)!);
  }
  const code = `self.onmessage=({data})=>self.postMessage({
    span:(${positionGraphRanks})(data.ranks), x:data.ranks.map(row=>row.map(slot=>slot.x))
  })`;
  scheduler.run<LayoutJobs['graph'], { span: number; x: number[][] }>(code, { ranks: input }, (result, error) => {
    if (!result || !current()) return done(undefined, error);
    ranks.forEach((row, i) => row.forEach((slot, j) => { slot.x = result.x[i][j]; }));
    done(result.span);
  });
}
