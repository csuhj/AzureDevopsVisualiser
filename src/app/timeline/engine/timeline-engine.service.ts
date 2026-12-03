import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AssigneeFilterService } from '../../core/filters/assignee-filter.service';
import { SprintFilterService } from '../../core/filters/sprint-filter.service';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { LaneCell, computeLaneLayouts } from './lane-layout';
import { computeNextRealTimePosition } from './real-time-clock.util';
import {
  ItemSnapshot,
  TimelineIndex,
  buildTimelineIndex,
  computeDelta,
  computeStateAtTime,
  nextEventTimestampAfter,
} from './timeline-index';

export type PlaybackMode = 'event-stepped' | 'real-time';

/**
 * Signal store driving the swimlane visualisation: builds the timeline index
 * once data loads, exposes the current position/snapshot/lane layout as
 * computed signals, and owns the two playback clocks (event-stepped and
 * real-time-scaled) behind one shared seekToTime().
 */
@Injectable({ providedIn: 'root' })
export class TimelineEngineService {
  private readonly history = inject(WorkItemHistoryService);
  private readonly assigneeFilter = inject(AssigneeFilterService);
  private readonly sprintFilter = inject(SprintFilterService);

  private readonly index = computed<TimelineIndex | null>(() =>
    this.history.isLoaded() ? buildTimelineIndex(this.history.workItems()) : null,
  );

  readonly mode = signal<PlaybackMode>('event-stepped');
  readonly playing = signal(false);
  readonly position = signal(0);
  readonly isDragging = signal(false);

  readonly stepDelayMs = signal(400);
  readonly simSecondsPerRealDay = signal(90);
  readonly maxIdleWallClockMs = signal(3000);
  readonly columnsPerLane = signal(8);

  readonly compactMode = signal(false);
  readonly compactColumnsPerLane = signal(12);

  /** The column count actually used for packing/rendering, given the current mode. */
  readonly activeColumnsPerLane = computed(() =>
    this.compactMode() ? this.compactColumnsPerLane() : this.columnsPerLane(),
  );

  readonly lastChangedItemIds = signal<ReadonlySet<number>>(new Set());

  private clockHandle: ReturnType<typeof setTimeout> | number | null = null;
  private usingRaf = false;

  readonly snapshot = computed<ReadonlyMap<number, ItemSnapshot>>(() => {
    const idx = this.index();
    return idx ? computeStateAtTime(idx, this.position()) : new Map();
  });

  readonly laneLayout = computed<ReadonlyMap<string, LaneCell[]>>(() => {
    const idx = this.index();
    if (!idx) {
      return new Map();
    }
    const laneOrder = this.history.lanes().map((l) => l.state);
    return computeLaneLayouts(
      this.snapshot(),
      (_id, item) =>
        this.assigneeFilter.passesFilter(item.assignedTo) &&
        this.sprintFilter.passesFilter(item.sprint),
      laneOrder,
      this.activeColumnsPerLane(),
    );
  });

  constructor() {
    // Each newly loaded dataset starts paused at its own beginning (not wherever the
    // previous one was left), and unloading stops any playback still running.
    // Keyed on the revisions rather than the index, so switching lanes between
    // board columns and states keeps the current position.
    effect(() => {
      const loaded = this.history.isLoaded();
      this.history.revisions();
      untracked(() => {
        this.pause();
        this.lastChangedItemIds.set(new Set());
        if (loaded) {
          this.position.set(this.history.timelineRange().start.getTime());
        }
      });
    });
  }

  seekToTime(t: number): void {
    const idx = this.index();
    if (!idx) {
      return;
    }
    const range = this.history.timelineRange();
    const clamped = Math.min(Math.max(t, range.start.getTime()), range.end.getTime());
    const delta = computeDelta(idx, this.position(), clamped);
    this.lastChangedItemIds.set(new Set(delta.map((e) => e.workItemId)));
    this.position.set(clamped);
  }

  play(): void {
    if (this.playing() || !this.index()) {
      return;
    }
    this.playing.set(true);
    if (this.mode() === 'event-stepped') {
      this.runEventSteppedClock();
    } else {
      this.runRealTimeClock();
    }
  }

  pause(): void {
    this.playing.set(false);
    this.stopClock();
  }

  toggle(): void {
    if (this.playing()) {
      this.pause();
    } else {
      this.play();
    }
  }

  setMode(mode: PlaybackMode): void {
    if (this.mode() === mode) {
      return;
    }
    const wasPlaying = this.playing();
    if (wasPlaying) {
      this.pause();
    }
    this.mode.set(mode);
    if (wasPlaying) {
      this.play();
    }
  }

  private stopClock(): void {
    if (this.clockHandle === null) {
      return;
    }
    if (this.usingRaf) {
      cancelAnimationFrame(this.clockHandle as number);
    } else {
      clearTimeout(this.clockHandle as ReturnType<typeof setTimeout>);
    }
    this.clockHandle = null;
  }

  private runEventSteppedClock(): void {
    const idx = this.index();
    if (!idx) {
      this.playing.set(false);
      return;
    }
    this.usingRaf = false;
    const tick = () => {
      const next = nextEventTimestampAfter(idx, this.position());
      if (next === undefined) {
        this.pause();
        return;
      }
      this.seekToTime(next);
      this.clockHandle = setTimeout(tick, this.stepDelayMs());
    };
    tick();
  }

  private runRealTimeClock(): void {
    const idx = this.index();
    if (!idx) {
      this.playing.set(false);
      return;
    }
    this.usingRaf = true;
    const rangeEndMs = this.history.timelineRange().end.getTime();
    let lastFrameTime = performance.now();

    const tick = (now: number) => {
      const elapsedRealMs = now - lastFrameTime;
      lastFrameTime = now;

      // After the last event, aim for the range end, so a quiet tail (e.g. the days after
      // the sprint) is skipped like any other idle gap instead of stalling playback.
      const nextEventT = nextEventTimestampAfter(idx, this.position()) ?? rangeEndMs;
      const nextPosition = computeNextRealTimePosition({
        position: this.position(),
        elapsedRealMs,
        simSecondsPerRealDay: this.simSecondsPerRealDay(),
        nextEventT,
        maxIdleWallClockMs: this.maxIdleWallClockMs(),
        rangeEndMs,
      });
      this.seekToTime(nextPosition);

      if (nextPosition >= rangeEndMs) {
        this.pause();
        return;
      }
      this.clockHandle = requestAnimationFrame(tick);
    };
    this.clockHandle = requestAnimationFrame(tick);
  }
}
