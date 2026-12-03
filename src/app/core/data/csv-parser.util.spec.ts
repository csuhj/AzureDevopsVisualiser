import { CsvHeaderMismatchError, parseWorkItemRevisionsCsv } from './csv-parser.util';

const VALID_HEADER =
  '"Work Item ID","Work Item Revision Last Updated","Work Item Revision Iteration Path",' +
  '"Work Item Revision Title","Work Item Revision State","Work Item Revision Reason",' +
  '"Work Item Revision Assigned To"';

describe('parseWorkItemRevisionsCsv', () => {
  it('parses well-formed rows into normalized revisions', () => {
    const csv =
      VALID_HEADER +
      '\n' +
      '"101","14-03-2026 10:20:30","Team\\Sprint 2","Add an export button","New","New","Alice Smith"';

    const revisions = parseWorkItemRevisionsCsv(csv);

    expect(revisions.length).toBe(1);
    expect(revisions[0].workItemId).toBe(101);
    expect(revisions[0].state).toBe('New');
    expect(revisions[0].iterationPath).toBe('Team\\Sprint 2');
    expect(revisions[0].assignedTo).toBe('Alice Smith');
  });

  it('correctly parses a title with embedded, doubled double-quotes (RFC4180 escaping)', () => {
    const csv =
      VALID_HEADER +
      '\n' +
      '"102","14-03-2026 11:05:00","Team\\Sprint 2",' +
      '"Treat quoted separators as text (comma "","" / semicolon "";"")",' +
      '"Code review","Moved to state Code review","Alice Smith"';

    const revisions = parseWorkItemRevisionsCsv(csv);

    expect(revisions.length).toBe(1);
    expect(revisions[0].title).toBe('Treat quoted separators as text (comma "," / semicolon ";")');
    expect(revisions[0].state).toBe('Code review');
  });

  it('skips a row with a non-numeric work item id, keeping the rest', () => {
    const csv =
      VALID_HEADER +
      '\n' +
      '"not-a-number","14-03-2026 10:20:30","Team\\Sprint 2","Title","New","New","Someone"\n' +
      '"103","14-03-2026 12:00:00","Team\\Sprint 2","Title 2","Closed","Moved out of state Code review","Casey Lee"';

    const revisions = parseWorkItemRevisionsCsv(csv);

    expect(revisions.length).toBe(1);
    expect(revisions[0].workItemId).toBe(103);
  });

  it('skips a row with an unparseable timestamp, keeping the rest', () => {
    const csv =
      VALID_HEADER +
      '\n' +
      '"104","not-a-date","Team\\Sprint 2","Title","New","New","Someone"\n' +
      '"105","14-03-2026 13:45:15","Team\\Sprint 2","Title 2","New","New","Bob Jones"';

    const revisions = parseWorkItemRevisionsCsv(csv);

    expect(revisions.length).toBe(1);
    expect(revisions[0].workItemId).toBe(105);
  });

  it('throws CsvHeaderMismatchError when the export format has changed', () => {
    const csv = '"Some Other Column","Another Column"\n"a","b"';
    expect(() => parseWorkItemRevisionsCsv(csv)).toThrowError(CsvHeaderMismatchError);
  });
});
