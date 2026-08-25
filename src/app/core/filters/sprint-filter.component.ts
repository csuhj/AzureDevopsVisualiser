import { Component, inject } from '@angular/core';
import { WorkItemHistoryService } from '../data/work-item-history.service';
import { SprintFilterService } from './sprint-filter.service';

@Component({
  selector: 'app-sprint-filter',
  standalone: true,
  template: `
    <div class="sprint-filter">
      <span class="label">Iteration (as of current time):</span>
      @for (sprint of sprints(); track sprint) {
        <label class="chip" [class.selected]="filter.isSelected(sprint)">
          <input type="checkbox" [checked]="filter.isSelected(sprint)" (change)="filter.toggle(sprint)" />
          {{ sprint }}
        </label>
      }
      @if (filter.selectedSprints()) {
        <button type="button" class="clear" (click)="filter.clear()">Clear filter</button>
      }
    </div>
  `,
  styles: [
    `
      .sprint-filter {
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
export class SprintFilterComponent {
  private readonly history = inject(WorkItemHistoryService);
  readonly filter = inject(SprintFilterService);
  readonly sprints = this.history.sprints;
}
