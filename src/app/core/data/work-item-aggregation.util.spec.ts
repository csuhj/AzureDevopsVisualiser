import {
  aggregateWorkItems,
  deriveAssignees,
  deriveLanes,
  deriveSprints,
  NoRevisionsError,
} from './work-item-aggregation.util';
import { WorkItemRevision } from './models/work-item-revision.model';
import { WorkItem } from './models/work-item.model';

let nextRowIndex = 0;
type RevInput = Partial<Omit<WorkItemRevision, 'timestamp'>> & {
  workItemId: number;
  timestamp: string;
  state: string;
};
function rev(partial: RevInput): WorkItemRevision {
  return {
    iterationPath: 'Team\\Sprint 1',
    title: 'Some title',
    reason: 'Some reason',
    assignedTo: 'Alice Smith',
    sourceRowIndex: nextRowIndex++,
    ...partial,
    timestamp: new Date(partial.timestamp),
  };
}

describe('aggregateWorkItems', () => {
  it('computes the timeline range from the earliest and latest revision across all work items', () => {
    const revisions: WorkItemRevision[] = [
      rev({ workItemId: 1, timestamp: '2026-07-09T09:00:00', state: 'New', iterationPath: 'Team\\Sprint 1' }),
      rev({ workItemId: 1, timestamp: '2026-08-19T17:00:00', state: 'Closed', iterationPath: 'Team\\Sprint 2' }),
    ];

    const result = aggregateWorkItems(revisions);

    expect(result.timelineRange.start).toEqual(new Date('2026-07-09T09:00:00'));
    expect(result.timelineRange.end).toEqual(new Date('2026-08-19T17:00:00'));
  });

  it('records the first observed revision as an arrival event, not a transition', () => {
    const revisions: WorkItemRevision[] = [
      rev({ workItemId: 1, timestamp: '2026-06-05T09:00:00', state: 'Code review' }),
      rev({ workItemId: 1, timestamp: '2026-07-20T09:00:00', state: 'Resolved' }),
    ];

    const result = aggregateWorkItems(revisions);
    const item = result.workItems.find((w) => w.id === 1)!;

    expect(item.timelineEvents.length).toBe(2);
    expect(item.timelineEvents[0]).toEqual(
      jasmine.objectContaining({ fromState: null, toState: 'Code review' }),
    );
    expect(item.timelineEvents[1]).toEqual(
      jasmine.objectContaining({ fromState: 'Code review', toState: 'Resolved' }),
    );
  });

  it('dedupes consecutive same-state revisions', () => {
    const revisions: WorkItemRevision[] = [
      rev({ workItemId: 1, timestamp: '2026-07-09T09:00:00', state: 'New' }),
      rev({ workItemId: 1, timestamp: '2026-07-09T09:00:06', state: 'New', assignedTo: 'Alice Smith' }),
      rev({ workItemId: 1, timestamp: '2026-07-10T09:00:00', state: 'Active' }),
    ];

    const result = aggregateWorkItems(revisions);
    const item = result.workItems.find((w) => w.id === 1)!;

    expect(item.timelineEvents.map((e) => e.toState)).toEqual(['New', 'Active']);
  });

  it('registers a mid-timeline move to a different iteration/backlog bucket as a lane transition like any other', () => {
    const revisions: WorkItemRevision[] = [
      rev({ workItemId: 1, timestamp: '2026-07-09T09:00:00', state: 'New', iterationPath: 'Team\\Sprint 1' }),
      rev({ workItemId: 1, timestamp: '2026-07-12T09:00:00', state: 'Obsolete', iterationPath: 'Team\\Soon timeframe' }),
      rev({ workItemId: 1, timestamp: '2026-07-15T09:00:00', state: 'Active', iterationPath: 'Team\\Sprint 1' }),
    ];

    const result = aggregateWorkItems(revisions);
    const item = result.workItems.find((w) => w.id === 1)!;

    expect(item.timelineEvents.map((e) => e.toState)).toEqual(['New', 'Obsolete', 'Active']);
  });

  it('throws NoRevisionsError when there are no revisions at all', () => {
    expect(() => aggregateWorkItems([])).toThrowError(NoRevisionsError);
  });
});

describe('deriveLanes', () => {
  function itemWithStates(...states: string[]): WorkItem {
    return {
      id: 1,
      title: 't',
      allRevisions: [],
      timelineEvents: states.map((toState) => ({
        workItemId: 1,
        timestamp: new Date(),
        fromState: null,
        toState,
        reason: '',
        assignedTo: '',
      })),
    };
  }

  it('orders known states per the preferred workflow order, regardless of input order', () => {
    const lanes = deriveLanes([itemWithStates('Closed', 'New', 'Active')]);
    expect(lanes.map((l) => l.state)).toEqual(['New', 'Active', 'Closed']);
  });

  it('appends unrecognized future state values alphabetically after known ones', () => {
    const lanes = deriveLanes([itemWithStates('New', 'Zeta unknown state', 'Alpha unknown state')]);
    expect(lanes.map((l) => l.state)).toEqual(['New', 'Alpha unknown state', 'Zeta unknown state']);
  });
});

describe('deriveAssignees', () => {
  it('returns the distinct, sorted set of assignees including the raw Unclassified value', () => {
    const items: WorkItem[] = [
      {
        id: 1,
        title: 't',
        timelineEvents: [],
        allRevisions: [
          rev({ workItemId: 1, timestamp: '2026-07-09T09:00:00', state: 'New', assignedTo: 'Bob Jones' }),
          rev({ workItemId: 1, timestamp: '2026-07-10T09:00:00', state: 'New', assignedTo: 'Unclassified' }),
        ],
      },
    ];

    expect(deriveAssignees(items)).toEqual(['Bob Jones', 'Unclassified']);
  });
});

describe('deriveSprints', () => {
  it('returns the distinct, naturally-sorted set of iteration path last segments', () => {
    const items: WorkItem[] = [
      {
        id: 1,
        title: 't',
        timelineEvents: [],
        allRevisions: [
          rev({ workItemId: 1, timestamp: '2026-07-09T09:00:00', state: 'New', iterationPath: 'Team\\Sprint 2' }),
          rev({ workItemId: 1, timestamp: '2026-07-10T09:00:00', state: 'New', iterationPath: 'Team\\Sprint 10' }),
          rev({ workItemId: 1, timestamp: '2026-07-11T09:00:00', state: 'New', iterationPath: 'Team' }),
        ],
      },
    ];

    expect(deriveSprints(items)).toEqual(['Sprint 2', 'Sprint 10', 'Team']);
  });
});
