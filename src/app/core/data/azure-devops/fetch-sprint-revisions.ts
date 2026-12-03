import { WorkItemLoadResult } from '../work-item-data-source';
import { AzureDevOpsReader } from './azure-devops-client';
import { SprintIteration, WorkItemTypeScope } from './azure-devops.model';
import {
  asOfInstants,
  buildWorkItemIdQuery,
  clipToWindow,
  isUnderAnyPath,
  replayUpdates,
  sprintEndExclusive,
  sprintWindow,
  toWorkItemRevisions,
} from './azure-devops-revisions.util';

export interface SprintRevisionRequest {
  sprints: readonly SprintIteration[];
  typeScope: WorkItemTypeScope;
  /** Days after the last sprint's end to keep following the same items. */
  overrunDays: number;
  now: Date;
}

const WIQL_CONCURRENCY = 4;
const HISTORY_CONCURRENCY = 6;

/**
 * Pulls the revision history of every work item that was in any of the
 * selected sprints during those sprints, clipped to the sprints' time window
 * plus an overrun period after the last one:
 *  1. WIQL queries (sampled through each sprint with ASOF) find the item IDs.
 *  2. Each item's update history is fetched (one small request per item).
 *  3. Updates are replayed into revisions and clipped to the window.
 * Request count scales with the sprints' size, not the project's. The result
 * carries the window as the timeline range (so it extends past the last
 * change) and the sprints as timeboxes to draw on the scrubber.
 */
export async function fetchSprintRevisions(
  reader: AzureDevOpsReader,
  request: SprintRevisionRequest,
  onProgress: (message: string) => void = () => undefined,
): Promise<WorkItemLoadResult> {
  const { sprints, typeScope, overrunDays, now } = request;
  if (sprints.length === 0) {
    throw new Error('Select at least one sprint.');
  }
  const paths = sprints.map((s) => s.path);
  const window = sprintWindow(sprints, now, overrunDays);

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
    // Keep only items that were in a selected sprint while the sprints ran;
    // joining one during the overrun period doesn't count.
    const inSprint = clipped.some(
      (s) => s.timestamp <= window.sprintsEnd && isUnderAnyPath(s.iterationPath, paths),
    );
    return inSprint ? clipped : [];
  });

  const revisions = toWorkItemRevisions(perItem.flat());
  if (revisions.length === 0) {
    throw new Error(noItemsMessage(typeScope));
  }
  return {
    revisions,
    range: { start: window.start, end: window.end },
    timeboxes: [...sprints]
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((s) => ({ label: s.name, start: s.start, end: sprintEndExclusive(s) })),
  };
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
