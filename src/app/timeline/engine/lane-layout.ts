import { ItemSnapshot } from './timeline-index';

export interface LaneCell {
  itemId: number;
  lane: string;
  row: number;
  col: number;
}

/**
 * Packs each visible item into a grid cell within its current lane, ordered
 * oldest-first by how long it's been in that lane (i.e. ascending by
 * `sinceMs` — the earlier an item arrived, the further "ahead" it sits).
 * This is stable in the sense that matters: for any two items that both
 * remain in the same lane, their relative order never changes as time
 * passes (age_a - age_b = sinceMs_b - sinceMs_a, a constant) — only an
 * item's own transition (entering/leaving) ever moves it, plus the
 * compaction shift on the items after it. Ties (identical `sinceMs`,
 * possible for simultaneous transitions) break by ascending work item id
 * for determinism.
 * Column count is expected to be held fixed by the caller during playback
 * (recomputed only on resize) — a changing column count mid-playback would
 * itself be a source of visual reshuffling.
 */
export function computeLaneLayouts(
  snapshot: ReadonlyMap<number, ItemSnapshot>,
  isVisible: (itemId: number, item: ItemSnapshot) => boolean,
  laneOrder: readonly string[],
  columnsPerLane: number,
): Map<string, LaneCell[]> {
  const byLane = new Map<string, LaneCell[]>();
  for (const lane of laneOrder) {
    byLane.set(lane, []);
  }

  const visibleEntries = [...snapshot.entries()]
    .filter(([itemId, item]) => isVisible(itemId, item))
    .sort(([aId, a], [bId, b]) => a.sinceMs - b.sinceMs || aId - bId);

  const laneCounts = new Map<string, number>();
  for (const [itemId, item] of visibleEntries) {
    const lane = item.state;
    if (!byLane.has(lane)) {
      byLane.set(lane, []); // defensive: a state not present in laneOrder still gets its own bucket
    }
    const localIndex = laneCounts.get(lane) ?? 0;
    laneCounts.set(lane, localIndex + 1);
    byLane.get(lane)!.push({
      itemId,
      lane,
      row: Math.floor(localIndex / columnsPerLane),
      col: localIndex % columnsPerLane,
    });
  }

  return byLane;
}
