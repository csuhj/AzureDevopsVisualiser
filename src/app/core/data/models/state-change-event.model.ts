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
  /**
   * When the item actually entered `toState`, if that was before `timestamp`
   * (an item already in its lane when a live load's window opens). Time in
   * lane counts from here; `timestamp` stays when the event shows on the timeline.
   */
  enteredAt?: Date;
  reason: string;
  assignedTo: string;
}
