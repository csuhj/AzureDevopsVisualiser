import { Injectable } from '@angular/core';
import { parseWorkItemRevisionsCsv } from './csv-parser.util';
import { WorkItemRevision } from './models/work-item-revision.model';
import { WorkItemDataSource } from './work-item-data-source';

/**
 * v1 data source: the CSV text comes from a file the user drags/drops (or
 * browses to) onto the UI rather than a bundled asset, so the app carries no
 * commercially sensitive data of its own and can load any export matching
 * the expected column headers. `provideFileText` is called by the drop-zone
 * UI before `WorkItemHistoryService.load()` triggers `loadRevisions()`.
 */
@Injectable({ providedIn: 'root' })
export class DroppedFileWorkItemDataSource implements WorkItemDataSource {
  private pendingCsvText: string | null = null;

  provideFileText(csvText: string): void {
    this.pendingCsvText = csvText;
  }

  async loadRevisions(): Promise<WorkItemRevision[]> {
    if (this.pendingCsvText === null) {
      throw new Error('No file has been provided yet.');
    }
    return parseWorkItemRevisionsCsv(this.pendingCsvText);
  }
}
