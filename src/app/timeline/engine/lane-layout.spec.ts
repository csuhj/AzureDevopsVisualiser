import { computeLaneLayouts } from './lane-layout';
import { ItemSnapshot } from './timeline-index';

describe('computeLaneLayouts', () => {
  const laneOrder = ['New', 'Active', 'Closed'];

  it('packs visible items ordered oldest-first (ascending sinceMs), independent of id order', () => {
    const snapshot = new Map<number, ItemSnapshot>([
      [3, { state: 'Active', assignedTo: 'A', sprint: 'Sprint 1', sinceMs: 200 }],
      [1, { state: 'Active', assignedTo: 'B', sprint: 'Sprint 1', sinceMs: 300 }],
      [2, { state: 'New', assignedTo: 'A', sprint: 'Sprint 1', sinceMs: 100 }],
    ]);

    const layout = computeLaneLayouts(snapshot, () => true, laneOrder, 2);

    expect(layout.get('New')!.map((c) => c.itemId)).toEqual([2]);
    // Item 3 (sinceMs 200) arrived before item 1 (sinceMs 300), so it sits first despite the higher id.
    expect(layout.get('Active')!.map((c) => c.itemId)).toEqual([3, 1]);
    expect(layout.get('Active')![0]).toEqual({ itemId: 3, lane: 'Active', row: 0, col: 0 });
    expect(layout.get('Active')![1]).toEqual({ itemId: 1, lane: 'Active', row: 0, col: 1 });
  });

  it('breaks ties on identical sinceMs by ascending work item id, for determinism', () => {
    const snapshot = new Map<number, ItemSnapshot>([
      [3, { state: 'Active', assignedTo: 'A', sprint: 'Sprint 1', sinceMs: 500 }],
      [1, { state: 'Active', assignedTo: 'A', sprint: 'Sprint 1', sinceMs: 500 }],
    ]);

    const layout = computeLaneLayouts(snapshot, () => true, laneOrder, 2);

    expect(layout.get('Active')!.map((c) => c.itemId)).toEqual([1, 3]);
  });

  it('wraps to a new row once a lane exceeds the column count', () => {
    const snapshot = new Map<number, ItemSnapshot>([
      [1, { state: 'Active', assignedTo: 'A', sprint: 'Sprint 1', sinceMs: 100 }],
      [2, { state: 'Active', assignedTo: 'A', sprint: 'Sprint 1', sinceMs: 200 }],
      [3, { state: 'Active', assignedTo: 'A', sprint: 'Sprint 1', sinceMs: 300 }],
    ]);

    const layout = computeLaneLayouts(snapshot, () => true, laneOrder, 2);

    expect(layout.get('Active')![2]).toEqual({ itemId: 3, lane: 'Active', row: 1, col: 0 });
  });

  it('excludes items the visibility predicate rejects, without reserving their slot', () => {
    const snapshot = new Map<number, ItemSnapshot>([
      [1, { state: 'Active', assignedTo: 'Bob Jones', sprint: 'Sprint 1', sinceMs: 100 }],
      [2, { state: 'Active', assignedTo: 'Casey Lee', sprint: 'Sprint 2', sinceMs: 200 }],
    ]);

    const layout = computeLaneLayouts(
      snapshot,
      (_id, item) => item.assignedTo === 'Casey Lee',
      laneOrder,
      2,
    );

    expect(layout.get('Active')!.map((c) => c.itemId)).toEqual([2]);
    expect(layout.get('Active')![0].col).toBe(0); // compacted, not left at its "original" col 1
  });
});
