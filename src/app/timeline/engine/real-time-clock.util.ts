export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface RealTimeAdvanceInput {
  position: number;
  elapsedRealMs: number;
  /** How many simulated seconds of history play out per real elapsed day, e.g. 90. */
  simSecondsPerRealDay: number;
  nextEventT: number | undefined;
  /** If reaching the next event at the current speed would take longer than this many
   *  real wall-clock ms, fast-forward straight to it instead of animating through the idle gap. */
  maxIdleWallClockMs: number;
  rangeEndMs: number;
}

/**
 * Computes the next timeline position for real-time-scaled playback.
 * Pure and framework-free so the fast-forward-through-idle-gaps behavior can
 * be unit tested without a real animation frame loop.
 */
export function computeNextRealTimePosition(input: RealTimeAdvanceInput): number {
  const { position, elapsedRealMs, simSecondsPerRealDay, nextEventT, maxIdleWallClockMs, rangeEndMs } =
    input;
  const simMsPerRealMs = (simSecondsPerRealDay * 1000) / MS_PER_DAY;

  if (nextEventT !== undefined) {
    const gapSimMs = nextEventT - position;
    const gapWallClockMs = gapSimMs / simMsPerRealMs;
    if (gapWallClockMs > maxIdleWallClockMs) {
      return nextEventT;
    }
  }

  const deltaSimMs = elapsedRealMs * simMsPerRealMs;
  const target = nextEventT !== undefined ? Math.min(position + deltaSimMs, nextEventT) : position + deltaSimMs;
  return Math.min(target, rangeEndMs);
}
