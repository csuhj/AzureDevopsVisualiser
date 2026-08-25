import { StateChangeEvent } from './state-change-event.model';
import { WorkItemRevision } from './work-item-revision.model';

export interface WorkItem {
  id: number;
  title: string;
  /** Full revision history, chronological. For future detail/audit views. */
  allRevisions: WorkItemRevision[];
  /** Deduped lane transitions, chronological. Drives the animation. */
  timelineEvents: StateChangeEvent[];
}
