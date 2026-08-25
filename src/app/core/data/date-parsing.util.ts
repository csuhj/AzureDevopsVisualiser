const DATE_PATTERN = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/;

/**
 * Parses the export's DD-MM-YYYY HH:MM:SS timestamp format explicitly.
 * Never use `new Date(rawString)` here: JS's locale-dependent parser would
 * silently swap day/month for day-of-month values <= 12.
 * Returns null (rather than throwing) on an unrecognized format, so one bad
 * row can be skipped without failing the whole load.
 */
export function parseRevisionTimestamp(raw: string): Date | null {
  const match = DATE_PATTERN.exec(raw.trim());
  if (!match) {
    return null;
  }
  const [, day, month, year, hours, minutes, seconds] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hours),
    Number(minutes),
    Number(seconds),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}
