import { WorkItemRevision } from './models/work-item-revision.model';

/**
 * Abstraction over "where the raw revision rows come from". Two sources
 * implement it: a CSV file the user drags/drops onto the UI
 * (DroppedFileWorkItemDataSource) and the live Azure DevOps REST API
 * (AzureDevOpsApiWorkItemDataSource). Each entry UI feeds its source and then
 * passes it to WorkItemHistoryService.load(); nothing downstream of that
 * service knows which one was used.
 */
export interface WorkItemDataSource {
  loadRevisions(): Promise<WorkItemRevision[]>;
}
