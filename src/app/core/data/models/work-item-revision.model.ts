/** Raw CSV row shape, 1:1 with the exported column headers. */
export interface RawWorkItemRevisionRow {
  'Work Item ID': string;
  'Work Item Revision Last Updated': string;
  'Work Item Revision Iteration Path': string;
  'Work Item Revision Title': string;
  'Work Item Revision State': string;
  'Work Item Revision Reason': string;
  'Work Item Revision Assigned To': string;
}

export const EXPECTED_CSV_HEADERS: readonly (keyof RawWorkItemRevisionRow)[] = [
  'Work Item ID',
  'Work Item Revision Last Updated',
  'Work Item Revision Iteration Path',
  'Work Item Revision Title',
  'Work Item Revision State',
  'Work Item Revision Reason',
  'Work Item Revision Assigned To',
];

/** Raw value ADO uses for "no owner yet" in the export. */
export const UNASSIGNED_LABEL = 'Unclassified';

/** Human-friendly label for the UI; the raw value is kept as the underlying filter key. */
export function toAssigneeDisplayLabel(assignedTo: string): string {
  return assignedTo === UNASSIGNED_LABEL ? 'Unassigned' : assignedTo;
}

/** Normalized, one per CSV row. `sourceRowIndex` breaks ties when timestamps collide. */
export interface WorkItemRevision {
  workItemId: number;
  timestamp: Date;
  iterationPath: string;
  title: string;
  state: string;
  reason: string;
  assignedTo: string;
  /**
   * The Kanban board column the item was in, when the source knows it (the
   * Azure DevOps loader does; CSV files don't). Lanes use it instead of the
   * state when board columns are shown.
   */
  boardColumn?: string;
  /**
   * When the item actually entered this revision's state, if that was before
   * `timestamp`. The Azure DevOps loader sets it on the revision it carries in
   * at the window start, so time in lane counts from the real move rather than
   * from the window start.
   */
  stateSince?: Date;
  /** The same for the board lane: its board column, or its state where it has none. */
  boardColumnSince?: Date;
  sourceRowIndex: number;
}
