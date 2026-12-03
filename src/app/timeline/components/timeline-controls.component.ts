import { Component, computed, inject } from '@angular/core';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { PlaybackMode, TimelineEngineService } from '../engine/timeline-engine.service';
import { computeTimeboxBands, timeboxLabelAt } from '../timebox-bands.util';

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

      <div class="scrubber-wrap">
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
        @if (timeboxBands().length > 0) {
          <!-- Decorative: the current sprint is also announced in the time readout. -->
          <div class="timebox-track" aria-hidden="true">
            @for (band of timeboxBands(); track $index) {
              <div
                class="timebox"
                [class.after]="band.kind === 'after'"
                [style.left.%]="band.leftPct"
                [style.width.%]="band.widthPct"
                [title]="band.title"
              >
                {{ band.label }}
              </div>
            }
          </div>
        }
      </div>

      <div class="current-time" aria-live="polite">
        {{ currentLabel() }}
        @if (currentTimebox()) {
          <span class="current-timebox">· {{ currentTimebox() }}</span>
        }
      </div>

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
      /* Take the header's full first row so the scrubber (and its sprint bands) can stretch. */
      :host {
        flex: 1 1 100%;
      }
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
      .scrubber-wrap {
        flex: 1;
        min-width: 240px;
        display: flex;
        flex-direction: column;
      }
      .scrubber {
        width: 100%;
        margin: 0;
      }
      /* Inset by about half the thumb width so band edges line up with thumb positions. */
      .timebox-track {
        position: relative;
        height: 16px;
        margin: 2px 8px 0;
      }
      .timebox {
        position: absolute;
        top: 0;
        bottom: 0;
        box-sizing: border-box;
        padding: 0 4px;
        border: 1px solid rgba(111, 168, 255, 0.6);
        border-radius: 3px;
        background: rgba(111, 168, 255, 0.18);
        font-size: 10px;
        line-height: 14px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .timebox.after {
        border: 1px dashed rgba(255, 255, 255, 0.3);
        background: none;
        opacity: 0.8;
      }
      .current-timebox {
        opacity: 0.75;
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

  /** The source's timeboxes (e.g. selected sprints) drawn under the scrubber; empty for CSV loads. */
  readonly timeboxBands = computed(() =>
    computeTimeboxBands(this.history.timeboxes(), this.rangeStartMs(), this.rangeEndMs()),
  );
  readonly currentTimebox = computed(() =>
    timeboxLabelAt(this.history.timeboxes(), this.engine.position()),
  );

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
