import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';

/**
 * Says what's loaded, e.g. "Azure DevOps · Sprint 180, Sprint 181 · …" or
 * "CSV file · export.csv", with the timeline's date span. The filters list
 * every sprint the loaded items touched, so this is the place to see what
 * was actually chosen.
 */
@Component({
  selector: 'app-data-source-summary',
  standalone: true,
  imports: [DatePipe],
  template: `
    @if (history.summary(); as summary) {
      <span class="source">{{ summary.source }}</span>
      <strong class="label">{{ summary.label }}</strong>
      @for (detail of summary.details ?? []; track $index) {
        <span class="detail">· {{ detail }}</span>
      }
    }
    @if (range(); as r) {
      <span class="detail">
        ·
        @if (r.sameYear) {
          {{ r.start | date: 'd MMM' }} – {{ r.end | date: 'd MMM y' }}
        } @else {
          {{ r.start | date: 'd MMM y' }} – {{ r.end | date: 'd MMM y' }}
        }
      </span>
    }
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 6px;
        font-size: 13px;
      }
      .source {
        padding: 1px 6px;
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 10px;
        font-size: 11px;
        opacity: 0.85;
      }
      .detail {
        opacity: 0.75;
      }
    `,
  ],
})
export class DataSourceSummaryComponent {
  readonly history = inject(WorkItemHistoryService);

  readonly range = computed(() => {
    if (!this.history.isLoaded()) {
      return null;
    }
    const { start, end } = this.history.timelineRange();
    return { start, end, sameYear: start.getFullYear() === end.getFullYear() };
  });
}
