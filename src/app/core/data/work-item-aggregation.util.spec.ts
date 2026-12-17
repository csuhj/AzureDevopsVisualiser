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

  describe('with board columns', () => {
    const boardColumns = ['New', 'Ready', 'In Development', 'For manual testing', 'Closed'];
    const revisions = (): WorkItemRevision[] => [
      rev({ workItemId: 1, timestamp: '2026-07-06T09:00:00', state: 'Active', boardColumn: 'Ready' }),
      rev({ workItemId: 1, timestamp: '2026-07-07T09:00:00', state: 'Active', boardColumn: 'In Development' }),
      rev({ workItemId: 1, timestamp: '2026-07-08T09:00:00', state: 'Fixed', boardColumn: 'For manual testing' }),
      rev({ workItemId: 2, timestamp: '2026-07-06T09:00:00', state: 'Resolved', boardColumn: 'For manual testing' }),
      rev({ workItemId: 2, timestamp: '2026-07-09T09:00:00', state: 'Removed' }),
    ];

    it('moves cards between columns, including columns that share a state', () => {
      const [item1, item2] = aggregateWorkItems(revisions(), { boardColumns }).workItems;
      expect(item1.timelineEvents.map((e) => e.toState)).toEqual(['Ready', 'In Development', 'For manual testing']);
      // Removed has no column, so that lane is the state.
      expect(item2.timelineEvents.map((e) => e.toState)).toEqual(['For manual testing', 'Removed']);
    });

    it('shows every column in board order, even empty ones, then lanes that are not columns', () => {
      const { lanes } = aggregateWorkItems(revisions(), { boardColumns });
      expect(lanes.map((l) => l.state)).toEqual([...boardColumns, 'Removed']);
    });

    it('uses states when no board columns are given', () => {
      const [item1] = aggregateWorkItems(revisions()).workItems;
      expect(item1.timelineEvents.map((e) => e.toState)).toEqual(['Active', 'Fixed']);
    });
  });

  describe('for an item already in its lane when the data starts', () => {
    // Carried in at the window start: Active since 1 June, in its column since 20 June.
    const revisions = (): WorkItemRevision[] => [
      rev({
        workItemId: 1,
        timestamp: '2026-07-06T09:00:00',
        state: 'Active',
        boardColumn: 'In Development',
        stateSince: new Date('2026-06-01T09:00:00'),
        boardColumnSince: new Date('2026-06-20T09:00:00'),
      }),
      rev({ workItemId: 1, timestamp: '2026-07-08T09:00:00', state: 'Resolved', boardColumn: 'For manual testing' }),
    ];

    it('dates its arrival in a state lane from when it entered the state', () => {
      const [item] = aggregateWorkItems(revisions()).workItems;
      expect(item.timelineEvents[0].timestamp).toEqual(new Date('2026-07-06T09:00:00'));
      expect(item.timelineEvents[0].enteredAt).toEqual(new Date('2026-06-01T09:00:00'));
      expect(Object.keys(item.timelineEvents[1])).not.toContain('enteredAt');
    });

    it('dates its arrival in a board column from when it entered the column', () => {
      const boardColumns = ['Ready', 'In Development', 'For manual testing'];
      const [item] = aggregateWorkItems(revisions(), { boardColumns }).workItems;
      expect(item.timelineEvents[0].enteredAt).toEqual(new Date('2026-06-20T09:00:00'));
    });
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
