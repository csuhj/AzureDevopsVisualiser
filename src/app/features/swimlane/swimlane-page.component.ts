import { Component, inject } from '@angular/core';
import { AzureDevOpsConnectionComponent } from '../../core/data/azure-devops/azure-devops-connection.component';
import { FileDropZoneComponent } from '../../core/data/file-drop-zone.component';
import { AssigneeFilterComponent } from '../../core/filters/assignee-filter.component';
import { AssigneeFilterService } from '../../core/filters/assignee-filter.service';
import { SprintFilterComponent } from '../../core/filters/sprint-filter.component';
import { SprintFilterService } from '../../core/filters/sprint-filter.service';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { DataSourceSummaryComponent } from './data-source-summary.component';
import { SwimlaneBoardComponent } from '../../timeline/components/swimlane-board.component';
import { TimelineControlsComponent } from '../../timeline/components/timeline-controls.component';

@Component({
  selector: 'app-swimlane-page',
  standalone: true,
  imports: [
    AssigneeFilterComponent,
    AzureDevOpsConnectionComponent,
    DataSourceSummaryComponent,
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
        <div class="data-source-row">
          <app-data-source-summary />
          <button type="button" class="load-different" (click)="loadDifferentData()">
            Load different data
          </button>
        </div>
        <app-timeline-controls />
        <div class="filter-row">
          <app-assignee-filter />
          <app-sprint-filter />
          @if (history.hasBoardColumns()) {
            <div class="lane-mode" role="radiogroup" aria-label="Lanes">
              Lanes:
              <label>
                <input
                  type="radio"
                  name="laneMode"
                  [checked]="history.laneMode() === 'boardColumns'"
                  (change)="history.laneMode.set('boardColumns')"
                />
                Board columns
              </label>
              <label>
                <input
                  type="radio"
                  name="laneMode"
                  [checked]="history.laneMode() === 'states'"
                  (change)="history.laneMode.set('states')"
                />
                States
              </label>
            </div>
          } @else if (history.boardColumnsUnavailable(); as reason) {
            <span class="lane-mode-note" [title]="reason">
              Lanes show states: the board's columns couldn't be read.
            </span>
          }
        </div>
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
      .data-source-row {
        flex: 1 1 100%;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 16px;
        padding: 8px 12px 0;
      }
      .filter-row {
        flex: 1 1 100%;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 12px;
        padding: 4px 12px 8px;
      }
      .lane-mode {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-left: 12px;
        font-size: 12px;
      }
      .lane-mode-note {
        margin-left: 12px;
        font-size: 12px;
        opacity: 0.75;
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
