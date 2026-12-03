import { Injectable, signal } from '@angular/core';
import { WorkItemDataSource, WorkItemLoadResult } from '../work-item-data-source';
import { AzureDevOpsClient } from './azure-devops-client';
import { AzureDevOpsConnection, SprintIteration, WorkItemTypeScope } from './azure-devops.model';
import { flattenIterations, workItemUrlPrefix } from './azure-devops-revisions.util';
import { fetchSprintRevisions } from './fetch-sprint-revisions';

export interface AzureDevOpsLoadRequest {
  connection: AzureDevOpsConnection;
  sprints: SprintIteration[];
  typeScope: WorkItemTypeScope;
  /** Days after the last sprint's end to keep showing, for work that finishes late. */
  overrunDays: number;
}

/**
 * Live data source: pulls revision history straight from the Azure DevOps
 * REST API in the browser, authenticated with the user's PAT. The connection
 * form calls `configure()` before passing this source to
 * `WorkItemHistoryService.load()`, mirroring how the dropped-file source is fed.
 */
@Injectable({ providedIn: 'root' })
export class AzureDevOpsApiWorkItemDataSource implements WorkItemDataSource {
  /** Human-readable progress while a load is running, else null. */
  readonly progress = signal<string | null>(null);

  private request: AzureDevOpsLoadRequest | null = null;

  configure(request: AzureDevOpsLoadRequest): void {
    this.request = request;
  }

  /** Sprints that have started, newest first, for the connection form's picker. */
  async listSprints(connection: AzureDevOpsConnection): Promise<SprintIteration[]> {
    const tree = await new AzureDevOpsClient(connection).getIterationTree();
    const now = Date.now();
    return flattenIterations(tree).filter((sprint) => sprint.start.getTime() <= now);
  }

  async load(): Promise<WorkItemLoadResult> {
    if (!this.request) {
      throw new Error('No Azure DevOps connection has been configured yet.');
    }
    const { connection, sprints, typeScope, overrunDays } = this.request;
    try {
      const result = await fetchSprintRevisions(
        new AzureDevOpsClient(connection),
        { sprints, typeScope, overrunDays, now: new Date() },
        (message) => this.progress.set(message),
      );
      const projectUrl = `${connection.organizationUrl}/${encodeURIComponent(connection.project.trim())}`;
      return { ...result, workItemUrlPrefix: workItemUrlPrefix(projectUrl) };
    } finally {
      this.progress.set(null);
    }
  }
}
