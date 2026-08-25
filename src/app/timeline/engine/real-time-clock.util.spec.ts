import { computeNextRealTimePosition, MS_PER_DAY } from './real-time-clock.util';

describe('computeNextRealTimePosition', () => {
  it('advances position proportionally to elapsed real time and the compression ratio', () => {
    // 90 sim-seconds per real day => 1000ms real elapsed = ~0.463 days of sim time.
    const next = computeNextRealTimePosition({
      position: 0,
      elapsedRealMs: 1000,
      simSecondsPerRealDay: 90,
      nextEventT: undefined,
      maxIdleWallClockMs: 3000,
      rangeEndMs: Number.MAX_SAFE_INTEGER,
    });
    const expectedDeltaSimMs = 1000 * ((90 * 1000) / MS_PER_DAY);
    expect(next).toBeCloseTo(expectedDeltaSimMs, 0);
  });

  it('never overshoots the next event when advancing normally', () => {
    const next = computeNextRealTimePosition({
      position: 0,
      elapsedRealMs: 100000, // a huge real-time step
      simSecondsPerRealDay: 90,
      nextEventT: 5000,
      maxIdleWallClockMs: 3000,
      rangeEndMs: Number.MAX_SAFE_INTEGER,
    });
    expect(next).toBe(5000);
  });

  it('fast-forwards straight to the next event when the idle gap exceeds the wall-clock cap', () => {
    // A 30-day gap at 90 sim-sec/day would take 2700 real seconds to play through normally.
    const gapSimMs = 30 * MS_PER_DAY;
    const next = computeNextRealTimePosition({
      position: 0,
      elapsedRealMs: 16, // a normal single frame
      simSecondsPerRealDay: 90,
      nextEventT: gapSimMs,
      maxIdleWallClockMs: 3000,
      rangeEndMs: Number.MAX_SAFE_INTEGER,
    });
    expect(next).toBe(gapSimMs);
  });

  it('never advances past rangeEndMs', () => {
    const next = computeNextRealTimePosition({
      position: 9990,
      elapsedRealMs: 100000,
      simSecondsPerRealDay: 90,
      nextEventT: undefined,
      maxIdleWallClockMs: 3000,
      rangeEndMs: 10000,
    });
    expect(next).toBe(10000);
  });
});
