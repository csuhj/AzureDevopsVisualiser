import Papa from 'papaparse';
import { parseRevisionTimestamp } from './date-parsing.util';
import { EXPECTED_CSV_HEADERS, RawWorkItemRevisionRow } from './models/work-item-revision.model';
import { WorkItemRevision } from './models/work-item-revision.model';

export class CsvHeaderMismatchError extends Error {
  constructor(actual: string[]) {
    super(
      `CSV header does not match the expected work item revision export format.\n` +
        `Expected: ${EXPECTED_CSV_HEADERS.join(', ')}\n` +
        `Actual:   ${actual.join(', ')}`,
    );
    this.name = 'CsvHeaderMismatchError';
  }
}

function validateHeader(fields: string[] | undefined): void {
  const actual = fields ?? [];
  const matches =
    actual.length === EXPECTED_CSV_HEADERS.length &&
    EXPECTED_CSV_HEADERS.every((expected, i) => actual[i] === expected);
  if (!matches) {
    throw new CsvHeaderMismatchError(actual);
  }
}

/**
 * Parses raw CSV text into normalized WorkItemRevision records.
 * Uses papaparse (RFC4180-aware) rather than a manual split — the export
 * contains titles with embedded, doubled double-quotes that a naive
 * comma/quote split would misparse.
 * Malformed individual rows are skipped with a console warning rather than
 * failing the whole load; a header mismatch throws, since it signals the
 * export format itself has changed.
 */
export function parseWorkItemRevisionsCsv(csvText: string): WorkItemRevision[] {
  const result = Papa.parse<RawWorkItemRevisionRow>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  validateHeader(result.meta.fields);

  const revisions: WorkItemRevision[] = [];
  result.data.forEach((row, index) => {
    const revision = normalizeRow(row, index);
    if (revision) {
      revisions.push(revision);
    } else {
      console.warn(`Skipping malformed work item revision row at index ${index}`, row);
    }
  });
  return revisions;
}

function normalizeRow(row: RawWorkItemRevisionRow, index: number): WorkItemRevision | null {
  const workItemId = Number(row['Work Item ID']);
  if (!Number.isFinite(workItemId)) {
    return null;
  }

  const timestamp = parseRevisionTimestamp(row['Work Item Revision Last Updated'] ?? '');
  if (!timestamp) {
    return null;
  }

  return {
    workItemId,
    timestamp,
    iterationPath: (row['Work Item Revision Iteration Path'] ?? '').trim(),
    title: row['Work Item Revision Title'] ?? '',
    state: (row['Work Item Revision State'] ?? '').trim(),
    reason: (row['Work Item Revision Reason'] ?? '').trim(),
    assignedTo: (row['Work Item Revision Assigned To'] ?? '').trim(),
    sourceRowIndex: index,
  };
}
