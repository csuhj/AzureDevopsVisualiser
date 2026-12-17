import { lastPathSegment } from '../../core/data/work-item-aggregation.util';
import { StateChangeEvent } from '../../core/data/models/state-change-event.model';
import { WorkItem } from '../../core/data/models/work-item.model';
import { WorkItemRevision } from '../../core/data/models/work-item-revision.model';

export interface IndexedEvent extends StateChangeEvent {
  seq: number;
}

export interface TimelineIndex {
  /** All lane transitions (including each item's arrival) across every item, globally sorted by time. */
  allEvents: IndexedEvent[];
  /** Deduped, sorted timestamps of allEvents — the tick schedule for event-stepped playback. */
  eventTimestamps: number[];
  perItemEvents: Map<number, IndexedEvent[]>;
  /** Full revision history per item — used to resolve "assignee at time T". */
  perItemRevisions: Map<number, WorkItemRevision[]>;
  itemIds: number[];
}

function compareEvents(a: StateChangeEvent, b: StateChangeEvent): number {
  return a.timestamp.getTime() - b.timestamp.getTime() || a.workItemId - b.workItemId;
}

export function buildTimelineIndex(workItems: WorkItem[]): TimelineIndex {
  const perItemRevisions = new Map<number, WorkItemRevision[]>();
  const unsorted: StateChangeEvent[] = [];

  for (const item of workItems) {
    perItemRevisions.set(item.id, item.allRevisions);
    unsorted.push(...item.timelineEvents);
  }

  const allEvents: IndexedEvent[] = [...unsorted]
    .sort(compareEvents)
    .map((event, seq) => ({ ...event, seq }));

  const perItemEvents = new Map<number, IndexedEvent[]>();
  for (const event of allEvents) {
    const list = perItemEvents.get(event.workItemId);
    if (list) {
      list.push(event);
    } else {
      perItemEvents.set(event.workItemId, [event]);
    }
  }

  const eventTimestamps = [...new Set(allEvents.map((e) => e.timestamp.getTime()))].sort(
    (a, b) => a - b,
  );

  return {
    allEvents,
    eventTimestamps,
    perItemEvents,
    perItemRevisions,
    itemIds: workItems.map((w) => w.id),
  };
}

/** Latest array element whose key is <= t, via binary search. Array must be sorted ascending by key. */
function latestAtOrBefore<T>(sorted: T[], keyFn: (item: T) => number, t: number): T | undefined {
  let lo = 0;
  let hi = sorted.length - 1;
  let result: T | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (keyFn(sorted[mid]) <= t) {
      result = sorted[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return result;
}

export interface ItemSnapshot {
  state: string;
  assignedTo: string;
  /** Last segment of the item's iteration path at time t, e.g. "Sprint 1". */
  sprint: string;
  /**
   * Epoch ms the item entered its current lane: the transition's time, or
   * earlier when the item was already in the lane before the data's window.
   */
  sinceMs: number;
}

/**
 * Which lane each item is in, and who it's assigned to, as of time `t`.
 * An item with no event at or before `t` has not "arrived" yet and is
 * omitted from the result entirely (not shown as a box).
 * Recomputed fresh via binary search on every call rather than via an
 * incremental cursor — at this data's scale (hundreds of items/events) this
 * is sub-millisecond and avoids cursor-divergence bugs on large scrubber jumps.
 */
export function computeStateAtTime(idx: TimelineIndex, t: number): Map<number, ItemSnapshot> {
  const result = new Map<number, ItemSnapshot>();
  for (const itemId of idx.itemIds) {
    const events = idx.perItemEvents.get(itemId);
    const latestEvent = events && latestAtOrBefore(events, (e) => e.timestamp.getTime(), t);
    if (!latestEvent) {
      continue;
    }
    const revisions = idx.perItemRevisions.get(itemId) ?? [];
    const latestRevision = latestAtOrBefore(revisions, (r) => r.timestamp.getTime(), t);
    result.set(itemId, {
      state: latestEvent.toState,
      assignedTo: latestRevision ? latestRevision.assignedTo : latestEvent.assignedTo,
      sprint: latestRevision ? lastPathSegment(latestRevision.iterationPath) : '',
      sinceMs: (latestEvent.enteredAt ?? latestEvent.timestamp).getTime(),
    });
  }
  return result;
}

/**
 * Events strictly after `fromT` and at-or-before `toT` (order-independent —
 * pass the smaller/larger of a from/to pair in either order). Used to know
 * exactly which items changed between two timeline positions, so only those
 * boxes animate rather than the whole board.
 */
export function computeDelta(idx: TimelineIndex, fromT: number, toT: number): IndexedEvent[] {
  const lo = Math.min(fromT, toT);
  const hi = Math.max(fromT, toT);
  return idx.allEvents.filter((e) => {
    const t = e.timestamp.getTime();
    return t > lo && t <= hi;
  });
}

/** Smallest event timestamp strictly greater than `t`, or undefined if `t` is at/after the last event. */
export function nextEventTimestampAfter(idx: TimelineIndex, t: number): number | undefined {
  let lo = 0;
  let hi = idx.eventTimestamps.length - 1;
  let result: number | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (idx.eventTimestamps[mid] > t) {
      result = idx.eventTimestamps[mid];
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return result;
}
