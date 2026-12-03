import { DroppedFileWorkItemDataSource } from './dropped-file-work-item-data-source';

const CSV =
  '"Work Item ID","Work Item Revision Last Updated","Work Item Revision Iteration Path",' +
  '"Work Item Revision Title","Work Item Revision State","Work Item Revision Reason",' +
  '"Work Item Revision Assigned To"\n' +
  '"1","18-08-2026 12:15:07","Team\\Sprint 2","A story","New","New","Alice Smith"';

describe('DroppedFileWorkItemDataSource', () => {
  it('names the file and passes on the work item link prefix', async () => {
    const source = new DroppedFileWorkItemDataSource();
    source.provideFileText(CSV, {
      fileName: 'sprint-180.csv',
      workItemUrlPrefix: 'https://dev.azure.com/my-org/Proj/_workitems/edit/',
    });
    const result = await source.load();
    expect(result.revisions.length).toBe(1);
    expect(result.summary).toEqual({ source: 'CSV file', label: 'sprint-180.csv' });
    expect(result.workItemUrlPrefix).toBe('https://dev.azure.com/my-org/Proj/_workitems/edit/');
  });

  it('gives no link prefix without one, and a generic name without a file name', async () => {
    const source = new DroppedFileWorkItemDataSource();
    source.provideFileText(CSV);
    const result = await source.load();
    expect(Object.keys(result)).not.toContain('workItemUrlPrefix');
    expect(result.summary?.label).toBe('Dropped file');
  });
});
