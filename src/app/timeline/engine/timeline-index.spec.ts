import { WorkItem } from '../../core/data/models/work-item.model';
import {
  buildTimelineIndex,
  computeDelta,
  computeStateAtTime,
  nextEventTimestampAfter,
} from './timeline-index';

function t(iso: string): Date {
  return new Date(iso);
}

function makeWorkItem(id: number): WorkItem {
  return {
    id,
    title: `Item ${id}`,
    allRevisions: [
      { workItemId: id, timestamp: t('2026-07-08T00:00:00'), iterationPath: 'Team\\Sprint 1', title: 't', state: 'New', reason: 'New', assignedTo: 'Bob Jones', sourceRowIndex: 0 },
      { workItemId: id, timestamp: t('2026-07-10T00:00:00'), iterationPath: 'Team\\Sprint 1', title: 't', state: 'Active', reason: 'Work started', assignedTo: 'Bob Jones', sourceRowIndex: 1 },
      // Reassignment with no state change — should not appear in timelineEvents, but should affect assignee-at-time-T.
      { workItemId: id, timestamp: t('2026-07-12T00:00:00'), iterationPath: 'Team\\Sprint 1', title: 't', state: 'Active', reason: 'Reassigned', assignedTo: 'Casey Lee', sourceRowIndex: 2 },
      { workItemId: id, timestamp: t('2026-07-15T00:00:00'), iterationPath: 'Team\\Sprint 1', title: 't', state: 'Closed', reason: 'Completed', assignedTo: 'Casey Lee', sourceRowIndex: 3 },
    ],
    timelineEvents: [
      { workItemId: id, timestamp: t('2026-07-08T00:00:00'), fromState: null, toState: 'New', reason: 'New', assignedTo: 'Bob Jones' },
      { workItemId: id, timestamp: t('2026-07-10T00:00:00'), fromState: 'New', toState: 'Active', reason: 'Work started', assignedTo: 'Bob Jones' },
      { workItemId: id, timestamp: t('2026-07-15T00:00:00'), fromState: 'Active', toState: 'Closed', reason: 'Completed', assignedTo: 'Casey Lee' },
    ],
  };
}

describe('computeStateAtTime', () => {
  const idx = buildTimelineIndex([makeWorkItem(1)]);

  it('omits an item before its first event (not yet arrived)', () => {
    const snapshot = computeStateAtTime(idx, t('2026-07-01T00:00:00').getTime());
    expect(snapshot.has(1)).toBe(false);
  });

  it('reports the state as of the latest transition at or before t', () => {
    const snapshot = computeStateAtTime(idx, t('2026-07-11T00:00:00').getTime());
    expect(snapshot.get(1)?.state).toBe('Active');
  });

  it('reflects a reassignment-only revision in the assignee, without a state-change event', () => {
    const beforeReassignment = computeStateAtTime(idx, t('2026-07-11T00:00:00').getTime());
    expect(beforeReassignment.get(1)?.assignedTo).toBe('Bob Jones');

    const afterReassignment = computeStateAtTime(idx, t('2026-07-13T00:00:00').getTime());
    expect(afterReassignment.get(1)?.state).toBe('Active'); // still Active — no lane change
    expect(afterReassignment.get(1)?.assignedTo).toBe('Casey Lee'); // but assignee has moved on
  });

  it('reports the sprint as the last iteration path segment at time t', () => {
    const snapshot = computeStateAtTime(idx, t('2026-07-11T00:00:00').getTime());
    expect(snapshot.get(1)?.sprint).toBe('Sprint 1');
  });

  it('updates the sprint when the item moves iteration mid-window, even without a state change', () => {
    const movedItem = makeWorkItem(2);
    movedItem.allRevisions.push({
      workItemId: 2,
      timestamp: t('2026-07-16T00:00:00'),
      iterationPath: 'Team\\Sprint 2',
      title: 't',
      state: 'Closed',
      reason: 'Moved to next sprint',
      assignedTo: 'Casey Lee',
      sourceRowIndex: 4,
    });
    const movedIdx = buildTimelineIndex([movedItem]);

    const before = computeStateAtTime(movedIdx, t('2026-07-15T12:00:00').getTime());
    expect(before.get(2)?.sprint).toBe('Sprint 1');

    const after = computeStateAtTime(movedIdx, t('2026-07-17T00:00:00').getTime());
    expect(after.get(2)?.sprint).toBe('Sprint 2');
    expect(after.get(2)?.state).toBe('Closed'); // unchanged from the prior transition
  });

  it('times the lane from the transition into it', () => {
    const snapshot = computeStateAtTime(idx, t('2026-07-13T00:00:00').getTime());
    expect(snapshot.get(1)?.sinceMs).toBe(t('2026-07-10T00:00:00').getTime());
  });

  it('times the lane from when the item really entered it, for one already there when the data starts', () => {
    const item = makeWorkItem(3);
    item.timelineEvents[0] = { ...item.timelineEvents[0], enteredAt: t('2026-06-01T00:00:00') };
    const snapshot = computeStateAtTime(buildTimelineIndex([item]), t('2026-07-09T00:00:00').getTime());
    expect(snapshot.get(3)?.sinceMs).toBe(t('2026-06-01T00:00:00').getTime());
  });
});

describe('computeDelta', () => {
  const idx = buildTimelineIndex([makeWorkItem(1), makeWorkItem(2)]);

  it('finds events strictly after fromT and at-or-before toT', () => {
    const delta = computeDelta(idx, t('2026-07-08T00:00:00').getTime(), t('2026-07-10T00:00:00').getTime());
    expect(delta.map((e) => e.toState)).toEqual(['Active', 'Active']);
  });

  it('is order-independent (same result scrubbing backward)', () => {
    const forward = computeDelta(idx, t('2026-07-08T00:00:00').getTime(), t('2026-07-15T00:00:00').getTime());
    const backward = computeDelta(idx, t('2026-07-15T00:00:00').getTime(), t('2026-07-08T00:00:00').getTime());
    expect(forward.length).toBe(backward.length);
  });
});

describe('nextEventTimestampAfter', () => {
  const idx = buildTimelineIndex([makeWorkItem(1)]);

  it('returns the next distinct event timestamp after t', () => {
    const next = nextEventTimestampAfter(idx, t('2026-07-08T00:00:00').getTime());
    expect(next).toBe(t('2026-07-10T00:00:00').getTime());
  });

  it('returns undefined once t is at or after the last event', () => {
    const next = nextEventTimestampAfter(idx, t('2026-07-15T00:00:00').getTime());
    expect(next).toBeUndefined();
  });
});
