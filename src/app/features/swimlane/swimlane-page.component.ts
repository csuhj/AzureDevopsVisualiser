import { Component, inject } from '@angular/core';
import { AzureDevOpsConnectionComponent } from '../../core/data/azure-devops/azure-devops-connection.component';
import { FileDropZoneComponent } from '../../core/data/file-drop-zone.component';
import { AssigneeFilterComponent } from '../../core/filters/assignee-filter.component';
import { AssigneeFilterService } from '../../core/filters/assignee-filter.service';
import { SprintFilterComponent } from '../../core/filters/sprint-filter.component';
import { SprintFilterService } from '../../core/filters/sprint-filter.service';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { SwimlaneBoardComponent } from '../../timeline/components/swimlane-board.component';
import { TimelineControlsComponent } from '../../timeline/components/timeline-controls.component';

@Component({
  selector: 'app-swimlane-page',
  standalone: true,
  imports: [
    AssigneeFilterComponent,
    AzureDevOpsConnectionComponent,
    SprintFilterComponent,
    FileDropZoneComponent,
    SwimlaneBoardComponent,
    TimelineControlsComponent,
  ],
  template: `
    @if (!history.isLoaded()) {
      <div class="load-options">
        <app-azure-devops-connection class="load-option" />
        <app-file-drop-zone class="load-option" />
      </div>
    } @else {
      <div class="page-header">
        <app-timeline-controls />
        <app-assignee-filter />
        <app-sprint-filter />
        <button type="button" class="load-different" (click)="loadDifferentData()">
          Load different data
        </button>
      </div>
      <app-swimlane-board class="page-board" />
    }
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-height: 0;
      }
      .page-header {
        flex: 0 0 auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        border-bottom: 1px solid rgba(255, 255, 255, 0.15);
      }
      .load-options {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: center;
        gap: 24px;
        padding: 32px;
      }
      .load-option {
        flex: 1 1 360px;
        max-width: 560px;
      }
      .page-board {
        flex: 1 1 auto;
        min-height: 0;
      }
      .load-different {
        margin: 6px 12px;
      }
    `,
  ],
})
export class SwimlanePageComponent {
  readonly history = inject(WorkItemHistoryService);
  private readonly assigneeFilter = inject(AssigneeFilterService);
  private readonly sprintFilter = inject(SprintFilterService);

  /** Filters are cleared too: their values (names, sprints) may not exist in the next dataset. */
  loadDifferentData(): void {
    this.history.reset();
    this.assigneeFilter.clear();
    this.sprintFilter.clear();
  }
}
