import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WorkItemRevision } from '../../core/data/models/work-item-revision.model';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { WorkItemLoadResult } from '../../core/data/work-item-data-source';
import { DataSourceSummaryComponent } from './data-source-summary.component';

function revision(workItemId: number, timestamp: Date): WorkItemRevision {
  return {
    workItemId,
    timestamp,
    iterationPath: 'Proj\\Sprint 1',
    title: 'T',
    state: 'New',
    reason: '',
    assignedTo: 'Alice Smith',
    sourceRowIndex: workItemId,
  };
}

describe('DataSourceSummaryComponent', () => {
  async function renderAfterLoading(result: WorkItemLoadResult): Promise<string> {
    await TestBed.configureTestingModule({
      imports: [DataSourceSummaryComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
    await TestBed.inject(WorkItemHistoryService).load({ load: async () => result });
    const fixture = TestBed.createComponent(DataSourceSummaryComponent);
    fixture.detectChanges();
    // The pieces are separate elements spaced by CSS, so join their own texts.
    return [...(fixture.nativeElement as HTMLElement).children]
      .map((piece) => piece.textContent!.replace(/\s+/g, ' ').trim())
      .join(' ');
  }

  it('shows the source, what was loaded, its details and the date span', async () => {
    const text = await renderAfterLoading({
      revisions: [revision(1, new Date(2026, 10, 3)), revision(2, new Date(2026, 11, 2))],
      summary: {
        source: 'Azure DevOps',
        label: 'Sprint 1, Sprint 2',
        details: ['Proj', 'stories and bugs'],
      },
    });
    expect(text).toBe(
      'Azure DevOps Sprint 1, Sprint 2 · Proj · stories and bugs · 3 Nov – 2 Dec 2026',
    );
  });

  it('gives both years for a span across a new year', async () => {
    const text = await renderAfterLoading({
      revisions: [revision(1, new Date(2025, 11, 29)), revision(2, new Date(2026, 0, 9))],
      summary: { source: 'CSV file', label: 'export.csv' },
    });
    expect(text).toBe('CSV file export.csv · 29 Dec 2025 – 9 Jan 2026');
  });
});
