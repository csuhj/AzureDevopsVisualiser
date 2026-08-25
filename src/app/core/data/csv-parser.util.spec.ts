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
      '"32622","18-08-2026 12:15:07","Team\\Sprint 2","Move thing onto NgRx store","New","New","Alice Smith"';

    const revisions = parseWorkItemRevisionsCsv(csv);

    expect(revisions.length).toBe(1);
    expect(revisions[0].workItemId).toBe(32622);
    expect(revisions[0].state).toBe('New');
    expect(revisions[0].iterationPath).toBe('Team\\Sprint 2');
    expect(revisions[0].assignedTo).toBe('Alice Smith');
  });

  it('correctly parses a title with embedded, doubled double-quotes (RFC4180 escaping)', () => {
    const csv =
      VALID_HEADER +
      '\n' +
      '"32616","18-08-2026 10:02:19","Team\\Sprint 2",' +
      '"FastStats expressions fail (decimal "","" / list "";"" not converted)",' +
      '"Code review","Moved to state Code review","Alice Smith"';

    const revisions = parseWorkItemRevisionsCsv(csv);

    expect(revisions.length).toBe(1);
    expect(revisions[0].title).toBe('FastStats expressions fail (decimal "," / list ";" not converted)');
    expect(revisions[0].state).toBe('Code review');
  });

  it('skips a row with a non-numeric work item id, keeping the rest', () => {
    const csv =
      VALID_HEADER +
      '\n' +
      '"not-a-number","18-08-2026 12:15:07","Team\\Sprint 2","Title","New","New","Someone"\n' +
      '"32611","18-08-2026 11:31:22","Team\\Sprint 2","Title 2","Closed","Moved out of state Code review","Casey Lee"';

    const revisions = parseWorkItemRevisionsCsv(csv);

    expect(revisions.length).toBe(1);
    expect(revisions[0].workItemId).toBe(32611);
  });

  it('skips a row with an unparseable timestamp, keeping the rest', () => {
    const csv =
      VALID_HEADER +
      '\n' +
      '"32611","not-a-date","Team\\Sprint 2","Title","New","New","Someone"\n' +
      '"32614","18-08-2026 07:16:58","Team\\Sprint 2","Title 2","New","New","Bob Jones"';

    const revisions = parseWorkItemRevisionsCsv(csv);

    expect(revisions.length).toBe(1);
    expect(revisions[0].workItemId).toBe(32614);
  });

  it('throws CsvHeaderMismatchError when the export format has changed', () => {
    const csv = '"Some Other Column","Another Column"\n"a","b"';
    expect(() => parseWorkItemRevisionsCsv(csv)).toThrowError(CsvHeaderMismatchError);
  });
});
