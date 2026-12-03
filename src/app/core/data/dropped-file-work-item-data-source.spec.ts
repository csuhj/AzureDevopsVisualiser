import { DroppedFileWorkItemDataSource } from './dropped-file-work-item-data-source';

const CSV =
  '"Work Item ID","Work Item Revision Last Updated","Work Item Revision Iteration Path",' +
  '"Work Item Revision Title","Work Item Revision State","Work Item Revision Reason",' +
  '"Work Item Revision Assigned To"\n' +
  '"1","18-08-2026 12:15:07","Team\\Sprint 2","A story","New","New","Alice Smith"';

describe('DroppedFileWorkItemDataSource', () => {
  it('passes on the work item link prefix when one is given', async () => {
    const source = new DroppedFileWorkItemDataSource();
    source.provideFileText(CSV, 'https://dev.azure.com/my-org/Proj/_workitems/edit/');
    const result = await source.load();
    expect(result.revisions.length).toBe(1);
    expect(result.workItemUrlPrefix).toBe('https://dev.azure.com/my-org/Proj/_workitems/edit/');
  });

  it('gives no link prefix without one', async () => {
    const source = new DroppedFileWorkItemDataSource();
    source.provideFileText(CSV);
    expect(Object.keys(await source.load())).toEqual(['revisions']);
  });
});
