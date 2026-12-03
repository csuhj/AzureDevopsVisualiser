import { Injectable } from '@angular/core';
import { parseWorkItemRevisionsCsv } from './csv-parser.util';
import { WorkItemDataSource, WorkItemLoadResult } from './work-item-data-source';

export interface CsvFileOptions {
  /** Shown above the board so it's clear which file is loaded. */
  fileName?: string;
  /** From the project link the user gave, so cards can link to Azure DevOps. */
  workItemUrlPrefix?: string | null;
}

/**
 * v1 data source: the CSV text comes from a file the user drags/drops (or
 * browses to) onto the UI rather than a bundled asset, so the app carries no
 * commercially sensitive data of its own and can load any export matching
 * the expected column headers. `provideFileText` is called by the drop-zone
 * UI before it passes this source to `WorkItemHistoryService.load()`.
 */
@Injectable({ providedIn: 'root' })
export class DroppedFileWorkItemDataSource implements WorkItemDataSource {
  private pendingCsvText: string | null = null;
  private pendingOptions: CsvFileOptions = {};

  provideFileText(csvText: string, options: CsvFileOptions = {}): void {
    this.pendingCsvText = csvText;
    this.pendingOptions = options;
  }

  async load(): Promise<WorkItemLoadResult> {
    if (this.pendingCsvText === null) {
      throw new Error('No file has been provided yet.');
    }
    // No sprint dates in the export: the timeline spans the revisions themselves.
    const revisions = parseWorkItemRevisionsCsv(this.pendingCsvText);
    const { fileName, workItemUrlPrefix } = this.pendingOptions;
    return {
      revisions,
      summary: { source: 'CSV file', label: fileName?.trim() || 'Dropped file' },
      ...(workItemUrlPrefix ? { workItemUrlPrefix } : {}),
    };
  }
}
