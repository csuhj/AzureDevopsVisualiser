import { WorkItemRevision } from '../models/work-item-revision.model';
import { AzureDevOpsReader } from './azure-devops-client';
import { SprintIteration, WorkItemTypeScope } from './azure-devops.model';
import {
  asOfInstants,
  buildWorkItemIdQuery,
  clipToWindow,
  isUnderAnyPath,
  replayUpdates,
  sprintWindow,
  toWorkItemRevisions,
} from './azure-devops-revisions.util';

export interface SprintRevisionRequest {
  sprints: readonly SprintIteration[];
  typeScope: WorkItemTypeScope;
  now: Date;
}

const WIQL_CONCURRENCY = 4;
const HISTORY_CONCURRENCY = 6;

/**
 * Pulls the revision history of every work item that was in any of the
 * selected sprints during those sprints, clipped to the sprints' time window:
 *  1. WIQL queries (sampled through each sprint with ASOF) find the item IDs.
 *  2. Each item's update history is fetched (one small request per item).
 *  3. Updates are replayed into revisions and clipped to the window.
 * Request count scales with the sprints' size, not the project's.
 */
export async function fetchSprintRevisions(
  reader: AzureDevOpsReader,
  request: SprintRevisionRequest,
  onProgress: (message: string) => void = () => undefined,
): Promise<WorkItemRevision[]> {
  const { sprints, typeScope, now } = request;
  if (sprints.length === 0) {
    throw new Error('Select at least one sprint.');
  }
  const paths = sprints.map((s) => s.path);
  const window = sprintWindow(sprints, now);

  onProgress('Finding work items in the selected sprints…');
  const idLists = await mapWithConcurrency(asOfInstants(sprints, now), WIQL_CONCURRENCY, (asOf) =>
    reader.queryWorkItemIds(buildWorkItemIdQuery(paths, typeScope, asOf)),
  );
  const ids = [...new Set(idLists.flat())].sort((a, b) => a - b);
  if (ids.length === 0) {
    throw new Error(noItemsMessage(typeScope));
  }

  let fetched = 0;
  onProgress(`Fetching history: 0 / ${ids.length} work items`);
  const perItem = await mapWithConcurrency(ids, HISTORY_CONCURRENCY, async (id) => {
    const updates = await reader.getWorkItemUpdates(id);
    onProgress(`Fetching history: ${++fetched} / ${ids.length} work items`);
    if (!updates) {
      return []; // deleted since
    }
    const clipped = clipToWindow(replayUpdates(id, updates), window);
    // Drop items whose only time in a selected sprint fell outside the window.
    return clipped.some((s) => isUnderAnyPath(s.iterationPath, paths)) ? clipped : [];
  });

  const revisions = toWorkItemRevisions(perItem.flat());
  if (revisions.length === 0) {
    throw new Error(noItemsMessage(typeScope));
  }
  return revisions;
}

function noItemsMessage(typeScope: WorkItemTypeScope): string {
  return typeScope === 'storiesAndBugs'
    ? 'No stories or bugs were found in the selected sprints. Try including all work item types.'
    : 'No work items were found in the selected sprints.';
}

/** Like Promise.all over `items.map(fn)`, but with at most `limit` calls in flight. Stops early on failure. */
async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;
  const worker = async (): Promise<void> => {
    while (!failed && next < items.length) {
      const index = next++;
      try {
        results[index] = await fn(items[index]);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
