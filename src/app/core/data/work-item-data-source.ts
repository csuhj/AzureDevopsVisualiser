import { WorkItemRevision } from './models/work-item-revision.model';

/** A labelled period to mark on the timeline, e.g. a sprint. */
export interface Timebox {
  label: string;
  start: Date;
  /** Exclusive. */
  end: Date;
}

/** What was loaded, for the line above the board that says what's being shown. */
export interface LoadedDataSummary {
  /** Where the data came from, e.g. `Azure DevOps` or `CSV file`. */
  source: string;
  /** What was loaded, e.g. the chosen sprints or the file name. */
  label: string;
  /** Qualifiers worth showing alongside, e.g. the project and load options. */
  details?: string[];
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
  /**
   * The Kanban board's columns, in board order, when the source read them.
   * Revisions then carry `boardColumn`, and lanes can show columns instead of states.
   */
  boardColumns?: string[];
  /** Why board columns couldn't be read, when the source tried and failed. */
  boardColumnsUnavailable?: string;
  /**
   * What a work item's ID is appended to for its page in Azure DevOps, e.g.
   * `https://dev.azure.com/my-org/My%20Project/_workitems/edit/`. Cards link
   * there when it's given.
   */
  workItemUrlPrefix?: string;
  summary?: LoadedDataSummary;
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
