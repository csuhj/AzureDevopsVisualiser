import { Component, computed, inject } from '@angular/core';
import { WorkItemHistoryService } from '../data/work-item-history.service';
import { FilterOption, MultiSelectFilterComponent } from './multi-select-filter.component';
import { SprintFilterService } from './sprint-filter.service';

@Component({
  selector: 'app-sprint-filter',
  standalone: true,
  imports: [MultiSelectFilterComponent],
  template: `
    <app-multi-select-filter
      label="Iteration"
      hint="Filters on the iteration each card is in at the current point in the timeline."
      [options]="options()"
      [selected]="filter.selectedSprints()"
      (toggled)="filter.toggle($event)"
      (cleared)="filter.clear()"
    />
  `,
})
export class SprintFilterComponent {
  private readonly history = inject(WorkItemHistoryService);
  readonly filter = inject(SprintFilterService);

  readonly options = computed<FilterOption[]>(() =>
    this.history.sprints().map((sprint) => ({ value: sprint, label: sprint })),
  );
}
