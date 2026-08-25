import { Component, computed, inject } from '@angular/core';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { PlaybackMode, TimelineEngineService } from '../engine/timeline-engine.service';

@Component({
  selector: 'app-timeline-controls',
  standalone: true,
  template: `
    <div class="controls">
      <button type="button" class="play-pause" (click)="engine.toggle()">
        {{ engine.playing() ? '⏸ Pause' : '▶ Play' }}
      </button>

      <div class="mode-toggle" role="radiogroup" aria-label="Playback mode">
        <label>
          <input
            type="radio"
            name="mode"
            [checked]="engine.mode() === 'event-stepped'"
            (change)="setMode('event-stepped')"
          />
          Event-stepped
        </label>
        <label>
          <input
            type="radio"
            name="mode"
            [checked]="engine.mode() === 'real-time'"
            (change)="setMode('real-time')"
          />
          Real-time
        </label>
      </div>

      @if (engine.mode() === 'event-stepped') {
        <label class="speed-input">
          Step delay
          <input
            type="number"
            min="50"
            max="5000"
            step="50"
            [value]="engine.stepDelayMs()"
            (change)="onStepDelayChange($event)"
          />
          ms
        </label>
      } @else {
        <label class="speed-input">
          Speed
          <input
            type="number"
            min="1"
            max="3600"
            step="1"
            [value]="engine.simSecondsPerRealDay()"
            (change)="onSimSecondsPerRealDayChange($event)"
          />
          sim-sec / real day
        </label>
      }

      <input
        type="range"
        class="scrubber"
        [min]="rangeStartMs()"
        [max]="rangeEndMs()"
        [value]="engine.position()"
        (pointerdown)="onDragStart()"
        (input)="onScrub($event)"
        (pointerup)="onDragEnd()"
        aria-label="Timeline position"
      />

      <div class="current-time" aria-live="polite">{{ currentLabel() }}</div>

      <label class="compact-toggle">
        <input
          type="checkbox"
          [checked]="engine.compactMode()"
          (change)="onCompactModeChange($event)"
        />
        Compact mode
      </label>
    </div>
  `,
  styles: [
    `
      .controls {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 8px 12px;
        flex-wrap: wrap;
      }
      .play-pause {
        min-width: 90px;
      }
      .mode-toggle {
        display: flex;
        gap: 12px;
        font-size: 13px;
      }
      .scrubber {
        flex: 1;
        min-width: 240px;
      }
      .current-time {
        font-size: 13px;
        white-space: nowrap;
        min-width: 160px;
      }
      .speed-input {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 12px;
        white-space: nowrap;
      }
      .speed-input input {
        width: 64px;
      }
      .compact-toggle {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 12px;
        white-space: nowrap;
      }
    `,
  ],
})
export class TimelineControlsComponent {
  readonly engine = inject(TimelineEngineService);
  private readonly history = inject(WorkItemHistoryService);

  readonly rangeStartMs = computed(() => this.history.timelineRange().start.getTime());
  readonly rangeEndMs = computed(() => this.history.timelineRange().end.getTime());

  readonly currentLabel = computed(() =>
    new Date(this.engine.position()).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
  );

  setMode(mode: PlaybackMode): void {
    this.engine.setMode(mode);
  }

  onDragStart(): void {
    this.engine.isDragging.set(true);
    if (this.engine.playing()) {
      this.engine.pause();
    }
  }

  onScrub(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.engine.seekToTime(value);
  }

  onDragEnd(): void {
    this.engine.isDragging.set(false);
  }

  onStepDelayChange(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(value) && value > 0) {
      this.engine.stepDelayMs.set(value);
    }
  }

  onSimSecondsPerRealDayChange(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(value) && value > 0) {
      this.engine.simSecondsPerRealDay.set(value);
    }
  }

  onCompactModeChange(event: Event): void {
    this.engine.compactMode.set((event.target as HTMLInputElement).checked);
  }
}
