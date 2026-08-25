import { Component, inject } from '@angular/core';
import { toAssigneeDisplayLabel } from '../data/models/work-item-revision.model';
import { WorkItemHistoryService } from '../data/work-item-history.service';
import { AssigneeFilterService } from './assignee-filter.service';

@Component({
  selector: 'app-assignee-filter',
  standalone: true,
  template: `
    <div class="assignee-filter">
      <span class="label">Assignee (as of current time):</span>
      @for (assignee of assignees(); track assignee) {
        <label class="chip" [class.selected]="filter.isSelected(assignee)">
          <input
            type="checkbox"
            [checked]="filter.isSelected(assignee)"
            (change)="filter.toggle(assignee)"
          />
          {{ displayLabel(assignee) }}
        </label>
      }
      @if (filter.selectedAssignees()) {
        <button type="button" class="clear" (click)="filter.clear()">Clear filter</button>
      }
    </div>
  `,
  styles: [
    `
      .assignee-filter {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        font-size: 12px;
      }
      .label {
        opacity: 0.75;
        margin-right: 4px;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 12px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        cursor: pointer;
        user-select: none;
      }
      .chip.selected {
        background: #3a5a8f;
      }
      .clear {
        margin-left: 8px;
      }
    `,
  ],
})
export class AssigneeFilterComponent {
  private readonly history = inject(WorkItemHistoryService);
  readonly filter = inject(AssigneeFilterService);

  readonly assignees = this.history.assignees;

  displayLabel(assignee: string): string {
    return toAssigneeDisplayLabel(assignee);
  }
}
