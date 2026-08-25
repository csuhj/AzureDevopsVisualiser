import { Injectable, signal } from '@angular/core';

/**
 * Holds only the user's selected filter set. Deliberately does not know
 * "who is assigned to what" — the filter is evaluated dynamically against
 * each work item's assignee *at the current timeline position*, which is
 * resolved by the timeline engine from its per-instant snapshot, not here.
 */
@Injectable({ providedIn: 'root' })
export class AssigneeFilterService {
  /** null = no filter applied (show all assignees). */
  readonly selectedAssignees = signal<Set<string> | null>(null);

  toggle(assignee: string): void {
    const current = this.selectedAssignees();
    const next = new Set(current ?? []);
    if (next.has(assignee)) {
      next.delete(assignee);
    } else {
      next.add(assignee);
    }
    this.selectedAssignees.set(next.size === 0 ? null : next);
  }

  clear(): void {
    this.selectedAssignees.set(null);
  }

  isSelected(assignee: string): boolean {
    return this.selectedAssignees()?.has(assignee) ?? false;
  }

  /** True when this assignee should currently be visible under the active filter. */
  passesFilter(assignee: string): boolean {
    const selected = this.selectedAssignees();
    return selected === null || selected.has(assignee);
  }
}
