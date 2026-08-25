import { Component, inject } from '@angular/core';
import { AssigneeFilterComponent } from '../../core/filters/assignee-filter.component';
import { SprintFilterComponent } from '../../core/filters/sprint-filter.component';
import { FileDropZoneComponent } from '../../core/data/file-drop-zone.component';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { SwimlaneBoardComponent } from '../../timeline/components/swimlane-board.component';
import { TimelineControlsComponent } from '../../timeline/components/timeline-controls.component';

@Component({
  selector: 'app-swimlane-page',
  standalone: true,
  imports: [
    AssigneeFilterComponent,
    SprintFilterComponent,
    FileDropZoneComponent,
    SwimlaneBoardComponent,
    TimelineControlsComponent,
  ],
  template: `
    @if (!history.isLoaded()) {
      <app-file-drop-zone />
    } @else {
      <div class="page-header">
        <app-timeline-controls />
        <app-assignee-filter />
        <app-sprint-filter />
        <button type="button" class="load-different" (click)="history.reset()">
          Load a different file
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
}
