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

/** Builds one item's deduped StateChangeEvent[] from its full sorted revision history. */
function buildTimelineEvents(sorted: WorkItemRevision[]): StateChangeEvent[] {
  const events: StateChangeEvent[] = [];
  let currentState: string | null = null;

  for (const revision of sorted) {
    if (revision.state === currentState) {
      continue; // no lane movement (reassignment/reason/title-only edit)
    }
    events.push({
      workItemId: revision.workItemId,
      timestamp: revision.timestamp,
      fromState: currentState,
      toState: revision.state,
      reason: revision.reason,
      assignedTo: revision.assignedTo,
    });
    currentState = revision.state;
  }

  return events;
}

export function deriveLanes(workItems: WorkItem[]): LaneDefinition[] {
  const observed = new Set<string>();
  for (const item of workItems) {
    for (const event of item.timelineEvents) {
      observed.add(event.toState);
    }
  }
  const known = LANE_ORDER.filter((state) => observed.has(state));
  const unknown = [...observed].filter((state) => !LANE_ORDER.includes(state)).sort();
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

export function aggregateWorkItems(rawRevisions: WorkItemRevision[]): AggregationResult {
  const timelineRange = computeTimelineRange(rawRevisions);
  const byItem = groupByWorkItemId(rawRevisions);

  const workItems: WorkItem[] = [];
  for (const [id, revisions] of byItem) {
    const sorted = [...revisions].sort(compareRevisions);
    workItems.push({
      id,
      title: sorted[sorted.length - 1].title,
      allRevisions: sorted,
      timelineEvents: buildTimelineEvents(sorted),
    });
  }
  workItems.sort((a, b) => a.id - b.id);

  return {
    workItems,
    lanes: deriveLanes(workItems),
    timelineRange,
    assignees: deriveAssignees(workItems),
    sprints: deriveSprints(workItems),
  };
}
