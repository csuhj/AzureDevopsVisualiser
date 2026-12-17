import { LANE_ORDER } from './lane-order';
import { LaneDefinition } from './models/lane-definition.model';
import { StateChangeEvent } from './models/state-change-event.model';
import { WorkItem } from './models/work-item.model';
import { WorkItemRevision } from './models/work-item-revision.model';

export interface AggregationResult {
  workItems: WorkItem[];
  lanes: LaneDefinition[];
  timelineRange: { start: Date; end: Date };
  assignees: string[];
  sprints: string[];
}

export interface AggregationOptions {
  /**
   * The Kanban board's columns, in board order. When given, lanes are board
   * columns: each revision's `boardColumn` (or its state, where it has none)
   * picks its lane, and every column is shown even while empty. Otherwise
   * lanes are the observed states.
   */
  boardColumns?: readonly string[];
}

export class NoRevisionsError extends Error {
  constructor() {
    super('No work item revisions found. Cannot compute a timeline window.');
    this.name = 'NoRevisionsError';
  }
}

export function lastPathSegment(iterationPath: string): string {
  const segments = iterationPath.split('\\');
  return segments[segments.length - 1]?.trim() ?? '';
}

function compareRevisions(a: WorkItemRevision, b: WorkItemRevision): number {
  return a.timestamp.getTime() - b.timestamp.getTime() || a.sourceRowIndex - b.sourceRowIndex;
}

function groupByWorkItemId(revisions: WorkItemRevision[]): Map<number, WorkItemRevision[]> {
  const groups = new Map<number, WorkItemRevision[]>();
  for (const revision of revisions) {
    const group = groups.get(revision.workItemId);
    if (group) {
      group.push(revision);
    } else {
      groups.set(revision.workItemId, [revision]);
    }
  }
  return groups;
}

function computeTimelineRange(revisions: WorkItemRevision[]): { start: Date; end: Date } {
  if (revisions.length === 0) {
    throw new NoRevisionsError();
  }
  const timestamps = revisions.map((r) => r.timestamp.getTime());
  return {
    start: new Date(Math.min(...timestamps)),
    end: new Date(Math.max(...timestamps)),
  };
}

/**
 * Builds one item's deduped lane transitions from its full sorted revision
 * history. Events' `fromState`/`toState` hold lane names: states, or board
 * columns when `useBoardColumns` is set. An event carries `enteredAt` when its
 * revision knows the item entered that lane earlier than its timestamp.
 */
function buildTimelineEvents(
  sorted: WorkItemRevision[],
  useBoardColumns: boolean,
): StateChangeEvent[] {
  const events: StateChangeEvent[] = [];
  let currentLane: string | null = null;

  for (const revision of sorted) {
    const lane = (useBoardColumns && revision.boardColumn) || revision.state;
    if (lane === currentLane) {
      continue; // no lane movement (reassignment/reason/title-only edit)
    }
    const enteredAt = useBoardColumns ? revision.boardColumnSince : revision.stateSince;
    events.push({
      workItemId: revision.workItemId,
      timestamp: revision.timestamp,
      fromState: currentLane,
      toState: lane,
      ...(enteredAt ? { enteredAt } : {}),
      reason: revision.reason,
      assignedTo: revision.assignedTo,
    });
    currentLane = lane;
  }

  return events;
}

/**
 * States: the observed ones, in LANE_ORDER, then any others alphabetically.
 * Board columns: all of them in board order, then any observed lanes that
 * aren't columns (states with no column, e.g. Removed) alphabetically.
 */
export function deriveLanes(
  workItems: WorkItem[],
  boardColumns?: readonly string[],
): LaneDefinition[] {
  const observed = new Set<string>();
  for (const item of workItems) {
    for (const event of item.timelineEvents) {
      observed.add(event.toState);
    }
  }
  const known = boardColumns ?? LANE_ORDER.filter((state) => observed.has(state));
  const unknown = [...observed].filter((lane) => !known.includes(lane)).sort();
  return [...known, ...unknown].map((state, order) => ({ state, order }));
}

export function deriveAssignees(workItems: WorkItem[]): string[] {
  const assignees = new Set<string>();
  for (const item of workItems) {
    for (const revision of item.allRevisions) {
      assignees.add(revision.assignedTo);
    }
  }
  return [...assignees].sort((a, b) => a.localeCompare(b));
}

/** Distinct sprint/iteration values (last path segment) observed anywhere in the loaded data. */
export function deriveSprints(workItems: WorkItem[]): string[] {
  const sprints = new Set<string>();
  for (const item of workItems) {
    for (const revision of item.allRevisions) {
      sprints.add(lastPathSegment(revision.iterationPath));
    }
  }
  return [...sprints].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export function aggregateWorkItems(
  rawRevisions: WorkItemRevision[],
  options: AggregationOptions = {},
): AggregationResult {
  const { boardColumns } = options;
  const timelineRange = computeTimelineRange(rawRevisions);
  const byItem = groupByWorkItemId(rawRevisions);

  const workItems: WorkItem[] = [];
  for (const [id, revisions] of byItem) {
    const sorted = [...revisions].sort(compareRevisions);
    workItems.push({
      id,
      title: sorted[sorted.length - 1].title,
      allRevisions: sorted,
      timelineEvents: buildTimelineEvents(sorted, boardColumns !== undefined),
    });
  }
  workItems.sort((a, b) => a.id - b.id);

  return {
    workItems,
    lanes: deriveLanes(workItems, boardColumns),
    timelineRange,
    assignees: deriveAssignees(workItems),
    sprints: deriveSprints(workItems),
  };
}
