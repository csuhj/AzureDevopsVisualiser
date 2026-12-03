import { Component, computed, inject } from '@angular/core';
import { toAssigneeDisplayLabel } from '../data/models/work-item-revision.model';
import { WorkItemHistoryService } from '../data/work-item-history.service';
import { AssigneeFilterService } from './assignee-filter.service';
import { FilterOption, MultiSelectFilterComponent } from './multi-select-filter.component';

@Component({
  selector: 'app-assignee-filter',
  standalone: true,
  imports: [MultiSelectFilterComponent],
  template: `
    <app-multi-select-filter
      label="Assignee"
      hint="Filters on who each card is assigned to at the current point in the timeline."
      [options]="options()"
      [selected]="filter.selectedAssignees()"
      (toggled)="filter.toggle($event)"
      (cleared)="filter.clear()"
    />
  `,
})
export class AssigneeFilterComponent {
  private readonly history = inject(WorkItemHistoryService);
  readonly filter = inject(AssigneeFilterService);

  readonly options = computed<FilterOption[]>(() =>
    this.history.assignees().map((assignee) => ({
      value: assignee,
      label: toAssigneeDisplayLabel(assignee),
    })),
  );
}
