import { parseRevisionTimestamp } from './date-parsing.util';

describe('parseRevisionTimestamp', () => {
  it('parses a day-first DD-MM-YYYY HH:MM:SS timestamp', () => {
    const result = parseRevisionTimestamp('18-08-2026 12:15:07');
    expect(result).not.toBeNull();
    expect(result!.getFullYear()).toBe(2026);
    expect(result!.getMonth()).toBe(7); // August, zero-indexed
    expect(result!.getDate()).toBe(18);
    expect(result!.getHours()).toBe(12);
    expect(result!.getMinutes()).toBe(15);
    expect(result!.getSeconds()).toBe(7);
  });

  it('treats a day-of-month <= 12 as day-first, not month-first', () => {
    // A naive `new Date(str)` would misinterpret this as 9 Aug (month-first).
    const result = parseRevisionTimestamp('08-09-2026 00:00:00');
    expect(result!.getMonth()).toBe(8); // September
    expect(result!.getDate()).toBe(8);
  });

  it('returns null for an unrecognized format', () => {
    expect(parseRevisionTimestamp('2026-08-18T12:15:07Z')).toBeNull();
    expect(parseRevisionTimestamp('not a date')).toBeNull();
    expect(parseRevisionTimestamp('')).toBeNull();
  });
});
