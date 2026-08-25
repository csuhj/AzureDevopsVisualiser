import { Injectable, signal } from '@angular/core';

/**
 * Holds only the user's selected sprint/iteration filter set. Like
 * AssigneeFilterService, evaluated dynamically against each work item's
 * iteration path *at the current timeline position* (resolved by the
 * timeline engine from its per-instant snapshot), not a fixed membership.
 */
@Injectable({ providedIn: 'root' })
export class SprintFilterService {
  /** null = no filter applied (show all sprints/iterations). */
  readonly selectedSprints = signal<Set<string> | null>(null);

  toggle(sprint: string): void {
    const current = this.selectedSprints();
    const next = new Set(current ?? []);
    if (next.has(sprint)) {
      next.delete(sprint);
    } else {
      next.add(sprint);
    }
    this.selectedSprints.set(next.size === 0 ? null : next);
  }

  clear(): void {
    this.selectedSprints.set(null);
  }

  isSelected(sprint: string): boolean {
    return this.selectedSprints()?.has(sprint) ?? false;
  }

  /** True when this sprint should currently be visible under the active filter. */
  passesFilter(sprint: string): boolean {
    const selected = this.selectedSprints();
    return selected === null || selected.has(sprint);
  }
}
