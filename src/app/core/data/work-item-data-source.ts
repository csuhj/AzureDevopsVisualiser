import { InjectionToken } from '@angular/core';
import { WorkItemRevision } from './models/work-item-revision.model';

/**
 * Abstraction over "where the raw revision rows come from". v1 is a CSV file
 * the user drags/drops onto the UI (DroppedFileWorkItemDataSource); a future
 * AzureDevOpsApiDataSource can implement this same interface to pull live
 * data via the Azure DevOps REST API/CLI without any consumer of
 * WorkItemHistoryService changing.
 */
export interface WorkItemDataSource {
  loadRevisions(): Promise<WorkItemRevision[]>;
}

export const WORK_ITEM_DATA_SOURCE = new InjectionToken<WorkItemDataSource>(
  'WORK_ITEM_DATA_SOURCE',
);
