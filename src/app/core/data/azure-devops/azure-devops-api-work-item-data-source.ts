import { Injectable, signal } from '@angular/core';
import { WorkItemRevision } from '../models/work-item-revision.model';
import { WorkItemDataSource } from '../work-item-data-source';
import { AzureDevOpsClient } from './azure-devops-client';
import { AzureDevOpsConnection, SprintIteration, WorkItemTypeScope } from './azure-devops.model';
import { flattenIterations } from './azure-devops-revisions.util';
import { fetchSprintRevisions } from './fetch-sprint-revisions';

export interface AzureDevOpsLoadRequest {
  connection: AzureDevOpsConnection;
  sprints: SprintIteration[];
  typeScope: WorkItemTypeScope;
}

/**
 * Live data source: pulls revision history straight from the Azure DevOps
 * REST API in the browser, authenticated with the user's PAT. The connection
 * form calls `configure()` before `WorkItemHistoryService.load()` triggers
 * `loadRevisions()`, mirroring how the dropped-file source is fed.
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

  async loadRevisions(): Promise<WorkItemRevision[]> {
    if (!this.request) {
      throw new Error('No Azure DevOps connection has been configured yet.');
    }
    const { connection, sprints, typeScope } = this.request;
    try {
      return await fetchSprintRevisions(
        new AzureDevOpsClient(connection),
        { sprints, typeScope, now: new Date() },
        (message) => this.progress.set(message),
      );
    } finally {
      this.progress.set(null);
    }
  }
}
