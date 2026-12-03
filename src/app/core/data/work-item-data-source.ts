import { WorkItemRevision } from './models/work-item-revision.model';

/** A labelled period to mark on the timeline, e.g. a sprint. */
export interface Timebox {
  label: string;
  start: Date;
  /** Exclusive. */
  end: Date;
}

export interface WorkItemLoadResult {
  revisions: WorkItemRevision[];
  /**
   * Explicit timeline window. When omitted, the timeline spans the revisions'
   * own earliest-to-latest timestamps. Either way it always covers every revision.
   */
  range?: { start: Date; end: Date };
  /** Periods to mark on the scrubber, in time order. */
  timeboxes?: Timebox[];
}

/**
 * Abstraction over "where the raw revision rows come from". Two sources
 * implement it: a CSV file the user drags/drops onto the UI
 * (DroppedFileWorkItemDataSource) and the live Azure DevOps REST API
 * (AzureDevOpsApiWorkItemDataSource). Each entry UI feeds its source and then
 * passes it to WorkItemHistoryService.load(); nothing downstream of that
 * service knows which one was used.
 */
export interface WorkItemDataSource {
  load(): Promise<WorkItemLoadResult>;
}
