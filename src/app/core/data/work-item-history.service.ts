import { Injectable, computed, signal } from '@angular/core';
import { LaneDefinition } from './models/lane-definition.model';
import { StateChangeEvent } from './models/state-change-event.model';
import { WorkItem } from './models/work-item.model';
import { WorkItemRevision } from './models/work-item-revision.model';
import { WorkItemDataSource } from './work-item-data-source';
import { aggregateWorkItems } from './work-item-aggregation.util';

/** Signal-based facade: the only thing feature components talk to for work item data. */
@Injectable({ providedIn: 'root' })
export class WorkItemHistoryService {
  private readonly rawRevisions = signal<WorkItemRevision[]>([]);

  readonly isLoaded = signal(false);
  readonly isLoading = signal(false);
  readonly loadError = signal<string | null>(null);
  /** The source of the current/most recent load, so each entry UI only shows its own progress and errors. */
  readonly activeSource = signal<WorkItemDataSource | null>(null);

  private readonly aggregation = computed(() => aggregateWorkItems(this.rawRevisions()));

  readonly workItems = computed<WorkItem[]>(() => this.aggregation().workItems);
  readonly lanes = computed<LaneDefinition[]>(() => this.aggregation().lanes);
  readonly timelineRange = computed<{ start: Date; end: Date }>(
    () => this.aggregation().timelineRange,
  );
  readonly assignees = computed<string[]>(() => this.aggregation().assignees);
  readonly sprints = computed<string[]>(() => this.aggregation().sprints);

  async load(source: WorkItemDataSource): Promise<void> {
    this.activeSource.set(source);
    this.isLoading.set(true);
    this.loadError.set(null);
    try {
      const revisions = await source.loadRevisions();
      this.rawRevisions.set(revisions);
      this.isLoaded.set(true);
    } catch (error) {
      this.loadError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.isLoading.set(false);
    }
  }

  /** Discards the loaded data and returns to the pre-load state, so different data can be loaded. */
  reset(): void {
    this.rawRevisions.set([]);
    this.isLoaded.set(false);
    this.loadError.set(null);
  }

  stateAt(workItemId: number, at: Date): string | undefined {
    const item = this.workItems().find((w) => w.id === workItemId);
    return latestEventAtOrBefore(item?.timelineEvents, at)?.toState;
  }

  eventsBetween(start: Date, end: Date): StateChangeEvent[] {
    const startMs = start.getTime();
    const endMs = end.getTime();
    return this.workItems()
      .flatMap((item) => item.timelineEvents)
      .filter((event) => event.timestamp.getTime() >= startMs && event.timestamp.getTime() <= endMs)
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }
}

function latestEventAtOrBefore(
  events: StateChangeEvent[] | undefined,
  at: Date,
): StateChangeEvent | undefined {
  if (!events || events.length === 0) {
    return undefined;
  }
  const atMs = at.getTime();
  let result: StateChangeEvent | undefined;
  for (const event of events) {
    if (event.timestamp.getTime() <= atMs) {
      result = event;
    } else {
      break;
    }
  }
  return result;
}
