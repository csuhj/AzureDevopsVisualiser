/**
 * A deduped lane transition, derived from WorkItemRevision[].
 * `fromState: null` marks the item's first observed state (its arrival), not a transition.
 */
export interface StateChangeEvent {
  workItemId: number;
  timestamp: Date;
  fromState: string | null;
  toState: string;
  reason: string;
  assignedTo: string;
}
