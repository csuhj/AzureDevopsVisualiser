/**
 * A deduped lane transition, derived from WorkItemRevision[]. `fromState` and
 * `toState` are lane names: states, or board columns when lanes show columns.
 * `fromState: null` marks the item's first observed lane (its arrival), not a transition.
 */
export interface StateChangeEvent {
  workItemId: number;
  timestamp: Date;
  fromState: string | null;
  toState: string;
  reason: string;
  assignedTo: string;
}
