import { formatDuration } from './duration-format.util';

describe('formatDuration', () => {
  it('formats sub-hour durations as HH:MM', () => {
    expect(formatDuration((2 * 60 + 5) * 60 * 1000)).toBe('02:05');
  });

  it('formats durations under a day with no day prefix', () => {
    const twentyThreeHoursMs = 23 * 60 * 60 * 1000;
    expect(formatDuration(twentyThreeHoursMs)).toBe('23:00');
  });

  it('adds a day count once the duration reaches 24 hours', () => {
    const oneDayTwoHoursMs = (24 + 2) * 60 * 60 * 1000;
    expect(formatDuration(oneDayTwoHoursMs)).toBe('1 days 02:00');
  });

  it('formats multi-day durations', () => {
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000 + 30 * 60 * 1000;
    expect(formatDuration(fourteenDaysMs)).toBe('14 days 03:30');
  });

  it('clamps negative durations to zero', () => {
    expect(formatDuration(-500)).toBe('00:00');
  });
});
