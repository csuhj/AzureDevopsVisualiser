import { Injectable, computed, signal } from '@angular/core';
import { LaneDefinition } from './models/lane-definition.model';
import { StateChangeEvent } from './models/state-change-event.model';
import { WorkItem } from './models/work-item.model';
import { WorkItemRevision } from './models/work-item-revision.model';
import {
  LoadedDataSummary,
  Timebox,
  WorkItemDataSource,
  WorkItemLoadResult,
} from './work-item-data-source';
import { aggregateWorkItems } from './work-item-aggregation.util';

/** What the swimlanes represent: the board's columns, or the work items' states. */
export type LaneMode = 'boardColumns' | 'states';

/** Signal-based facade: the only thing feature components talk to for work item data. */
@Injectable({ providedIn: 'root' })
export class WorkItemHistoryService {
  private readonly rawRevisions = signal<WorkItemRevision[]>([]);
  private readonly explicitRange = signal<WorkItemLoadResult['range']>(undefined);
  private readonly boardColumns = signal<string[]>([]);

  /** The loaded revisions; changes only when a new dataset loads (not when lanes are switched). */
  readonly revisions = this.rawRevisions.asReadonly();

  readonly isLoaded = signal(false);
  readonly isLoading = signal(false);
  readonly loadError = signal<string | null>(null);
  /** The source of the current/most recent load, so each entry UI only shows its own progress and errors. */
  readonly activeSource = signal<WorkItemDataSource | null>(null);

  /** Whether the loaded data came with board columns (Azure DevOps loads do; CSV files don't). */
  readonly hasBoardColumns = computed(() => this.boardColumns().length > 0);
  /** Why board columns couldn't be read for the loaded data, if the source tried and failed. */
  readonly boardColumnsUnavailable = signal<string | null>(null);
  /** The user's choice; board columns only apply when the data has them. Kept across loads. */
  readonly laneMode = signal<LaneMode>('boardColumns');
  readonly showingBoardColumns = computed(
    () => this.hasBoardColumns() && this.laneMode() === 'boardColumns',
  );

  private readonly aggregation = computed(() =>
    aggregateWorkItems(
      this.rawRevisions(),
      this.showingBoardColumns() ? { boardColumns: this.boardColumns() } : {},
    ),
  );

  readonly workItems = computed<WorkItem[]>(() => this.aggregation().workItems);
  readonly lanes = computed<LaneDefinition[]>(() => this.aggregation().lanes);
  /** The source's explicit window when it gives one (widened to cover every revision), else the revisions' own span. */
  readonly timelineRange = computed<{ start: Date; end: Date }>(() => {
    const own = this.aggregation().timelineRange;
    const explicit = this.explicitRange();
    if (!explicit) {
      return own;
    }
    return {
      start: new Date(Math.min(explicit.start.getTime(), own.start.getTime())),
      end: new Date(Math.max(explicit.end.getTime(), own.end.getTime())),
    };
  });
  /** Periods to mark on the scrubber (e.g. the selected sprints); empty for sources that don't supply them. */
  readonly timeboxes = signal<Timebox[]>([]);
  /** Null when the source can't link cards to Azure DevOps (e.g. a CSV file with no project link). */
  readonly workItemUrlPrefix = signal<string | null>(null);
  /** What's loaded (the chosen sprints, or the file), for display; null if the source didn't say. */
  readonly summary = signal<LoadedDataSummary | null>(null);
  readonly assignees = computed<string[]>(() => this.aggregation().assignees);
  readonly sprints = computed<string[]>(() => this.aggregation().sprints);

  async load(source: WorkItemDataSource): Promise<void> {
    this.activeSource.set(source);
    this.isLoading.set(true);
    this.loadError.set(null);
    try {
      const result = await source.load();
      this.explicitRange.set(result.range);
      this.timeboxes.set(result.timeboxes ?? []);
      this.boardColumns.set(result.boardColumns ?? []);
      this.boardColumnsUnavailable.set(result.boardColumnsUnavailable ?? null);
      this.workItemUrlPrefix.set(result.workItemUrlPrefix ?? null);
      this.summary.set(result.summary ?? null);
      this.rawRevisions.set(result.revisions);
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
    this.explicitRange.set(undefined);
    this.timeboxes.set([]);
    this.boardColumns.set([]);
    this.boardColumnsUnavailable.set(null);
    this.workItemUrlPrefix.set(null);
    this.summary.set(null);
    this.isLoaded.set(false);
    this.loadError.set(null);
  }

  /** The item's lane (state or board column, per the lane mode) at `at`. */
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
