import { parseRevisionTimestamp } from './date-parsing.util';

describe('parseRevisionTimestamp', () => {
  it('parses a day-first DD-MM-YYYY HH:MM:SS timestamp', () => {
    const result = parseRevisionTimestamp('14-03-2026 10:20:30');
    expect(result).not.toBeNull();
    expect(result!.getFullYear()).toBe(2026);
    expect(result!.getMonth()).toBe(2); // March, zero-indexed
    expect(result!.getDate()).toBe(14);
    expect(result!.getHours()).toBe(10);
    expect(result!.getMinutes()).toBe(20);
    expect(result!.getSeconds()).toBe(30);
  });

  it('treats a day-of-month <= 12 as day-first, not month-first', () => {
    // A naive `new Date(str)` would misinterpret this as 9 Aug (month-first).
    const result = parseRevisionTimestamp('08-09-2026 00:00:00');
    expect(result!.getMonth()).toBe(8); // September
    expect(result!.getDate()).toBe(8);
  });

  it('returns null for an unrecognized format', () => {
    expect(parseRevisionTimestamp('2026-03-14T10:20:30Z')).toBeNull();
    expect(parseRevisionTimestamp('not a date')).toBeNull();
    expect(parseRevisionTimestamp('')).toBeNull();
  });
});
