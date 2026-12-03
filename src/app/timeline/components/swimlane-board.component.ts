import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toAssigneeDisplayLabel } from '../../core/data/models/work-item-revision.model';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { formatDuration } from '../duration-format.util';
import { TimelineEngineService } from '../engine/timeline-engine.service';
import {
  TOOLTIP_WIDTH,
  VisibleArea,
  cellX,
  cellY,
  dimensionsFor,
  laneWidthPx,
  laneX,
  tooltipPosition,
} from '../layout-constants';
import { WorkItemBoxComponent } from './work-item-box.component';

interface BoardCell {
  itemId: number;
  x: number;
  y: number;
  lane: string;
  title: string;
  /** The work item's Azure DevOps page, when the data source can link to it. */
  url: string | null;
  assignedTo: string;
  durationLabel: string;
  justChanged: boolean;
}

@Component({
  selector: 'app-swimlane-board',
  standalone: true,
  imports: [WorkItemBoxComponent],
  template: `
    <div #viewport class="board-viewport" (scroll)="measureVisibleArea()">
      <div class="board" [style.width.px]="boardWidth()">
        @for (lane of lanes(); track lane.state; let i = $index) {
          <div
            class="lane-header"
            [class.compact]="compact()"
            [style.left.px]="laneXFor(i)"
            [style.width.px]="laneWidthPxValue()"
            [style.height.px]="dims().laneHeaderHeight"
            [title]="lane.state"
          >
            {{ lane.state }} ({{ laneCounts().get(lane.state) ?? 0 }} cards)
          </div>
          <div
            class="lane-band"
            [style.left.px]="laneXFor(i)"
            [style.width.px]="laneWidthPxValue()"
            [style.top.px]="dims().laneHeaderHeight"
          ></div>
        }

        <!-- One flat list for ALL boxes: DOM node identity (tracked by itemId) survives lane
             transitions, so only x/y change and the CSS transition can animate the move. -->
        @for (cell of flatCells(); track cell.itemId) {
          <app-work-item-box
            [x]="cell.x"
            [y]="cell.y"
            [workItemId]="cell.itemId"
            [title]="cell.title"
            [assignedTo]="cell.assignedTo"
            [durationLabel]="cell.durationLabel"
            [justChanged]="cell.justChanged"
            [suppressTransition]="isDragging()"
            [compact]="compact()"
            [url]="cell.url"
            (hoverChange)="onBoxHover(cell.itemId, $event)"
          />
        }

        @if (tooltip(); as tip) {
          <div
            class="box-tooltip"
            [class.above]="tip.above"
            role="tooltip"
            [style.left.px]="tip.x"
            [style.top.px]="tip.y"
            [style.width.px]="tooltipWidth"
          >
            <div class="tip-title">{{ tip.cell.title }}</div>
            <div>#{{ tip.cell.itemId }} · {{ tip.cell.assignedTo }}</div>
            <div class="tip-lane">In {{ tip.cell.lane }} for {{ tip.cell.durationLabel }}</div>
            @if (compact() && tip.cell.url) {
              <div class="tip-hint">Double-click to open in Azure DevOps</div>
            }
          </div>
        }
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
        overflow: hidden;
      }
      .board-viewport {
        height: 100%;
        overflow: auto;
      }
      .board {
        position: relative;
        height: 720px;
      }
      .lane-header {
        position: absolute;
        top: 0;
        box-sizing: border-box;
        padding: 4px 8px;
        font-size: 12px;
        font-weight: 600;
        color: var(--lane-header-fg, #cfd8e8);
        border-bottom: 1px solid rgba(255, 255, 255, 0.15);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .lane-header.compact {
        padding: 1px 3px;
        font-size: 9px;
      }
      .box-tooltip {
        position: absolute;
        z-index: 10;
        box-sizing: border-box;
        padding: 6px 8px;
        border-radius: 4px;
        background: #11161f;
        color: #e8ecf3;
        border: 1px solid rgba(255, 255, 255, 0.25);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
        font-size: 12px;
        line-height: 1.4;
        pointer-events: none;
      }
      .box-tooltip.above {
        transform: translateY(-100%);
      }
      .tip-title {
        font-weight: 600;
      }
      .tip-lane {
        opacity: 0.75;
      }
      .tip-hint {
        margin-top: 2px;
        font-size: 11px;
        opacity: 0.6;
      }
      .lane-band {
        position: absolute;
        bottom: 0;
        box-sizing: border-box;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
        background: var(--lane-band-bg, rgba(255, 255, 255, 0.02));
      }
    `,
  ],
})
export class SwimlaneBoardComponent {
  private readonly engine = inject(TimelineEngineService);
  private readonly history = inject(WorkItemHistoryService);

  readonly lanes = this.history.lanes;
  readonly isDragging = this.engine.isDragging;
  readonly compact = this.engine.compactMode;

  readonly dims = computed(() => dimensionsFor(this.compact()));
  readonly tooltipWidth = TOOLTIP_WIDTH;

  /** The item under the pointer, whose details show in a tooltip beside its box. */
  private readonly hoveredItemId = signal<number | null>(null);
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  /** Measured on hover (and scroll), so the tooltip can stay in view. */
  private readonly visibleArea = signal<VisibleArea>({ left: 0, right: 0, bottom: 0 });

  readonly laneCounts = computed<ReadonlyMap<string, number>>(() => {
    const layout = this.engine.laneLayout();
    const counts = new Map<string, number>();
    for (const [laneState, cells] of layout) {
      counts.set(laneState, cells.length);
    }
    return counts;
  });

  private readonly laneIndexByState = computed(() => {
    const map = new Map<string, number>();
    this.lanes().forEach((lane, i) => map.set(lane.state, i));
    return map;
  });

  readonly boardWidth = computed(
    () =>
      laneWidthPx(this.engine.activeColumnsPerLane(), this.dims()) *
      Math.max(this.lanes().length, 1),
  );

  laneXFor(index: number): number {
    return laneX(index, this.engine.activeColumnsPerLane(), this.dims());
  }

  laneWidthPxValue(): number {
    return laneWidthPx(this.engine.activeColumnsPerLane(), this.dims());
  }

  readonly flatCells = computed<BoardCell[]>(() => {
    const layout = this.engine.laneLayout();
    const laneIdx = this.laneIndexByState();
    const titleById = new Map(this.history.workItems().map((item) => [item.id, item.title]));
    const snapshot = this.engine.snapshot();
    const changed = this.engine.lastChangedItemIds();
    const columns = this.engine.activeColumnsPerLane();
    const dims = this.dims();
    const position = this.engine.position();
    const urlPrefix = this.history.workItemUrlPrefix();

    const result: BoardCell[] = [];
    for (const [laneState, cells] of layout) {
      const index = laneIdx.get(laneState) ?? 0;
      for (const cell of cells) {
        const itemSnapshot = snapshot.get(cell.itemId);
        result.push({
          itemId: cell.itemId,
          x: cellX(index, cell.col, columns, dims),
          y: cellY(cell.row, dims),
          lane: laneState,
          title: titleById.get(cell.itemId) ?? '',
          url: urlPrefix ? urlPrefix + cell.itemId : null,
          assignedTo: toAssigneeDisplayLabel(itemSnapshot?.assignedTo ?? ''),
          durationLabel: formatDuration(position - (itemSnapshot?.sinceMs ?? position)),
          justChanged: changed.has(cell.itemId),
        });
      }
    }
    return result;
  });

  /**
   * Follows the hovered box (so it moves with it during playback) and shows
   * live values, e.g. the time in lane keeps counting.
   */
  readonly tooltip = computed(() => {
    const id = this.hoveredItemId();
    const cell = id === null ? undefined : this.flatCells().find((c) => c.itemId === id);
    if (!cell) {
      return null;
    }
    return { cell, ...tooltipPosition(cell.x, cell.y, this.dims(), this.visibleArea()) };
  });

  constructor() {
    // A box removed from the board (filtered out, or scrubbed to before it existed)
    // never reports the pointer leaving, so forget it rather than show its tooltip
    // again unprompted if it comes back.
    effect(() => {
      const id = this.hoveredItemId();
      if (id !== null && !this.flatCells().some((c) => c.itemId === id)) {
        this.hoveredItemId.set(null);
      }
    });
  }

  onBoxHover(itemId: number, hovering: boolean): void {
    if (hovering) {
      this.measureVisibleArea();
      this.hoveredItemId.set(itemId);
    } else if (this.hoveredItemId() === itemId) {
      this.hoveredItemId.set(null);
    }
  }

  measureVisibleArea(): void {
    const el = this.viewport().nativeElement;
    this.visibleArea.set({
      left: el.scrollLeft,
      right: el.scrollLeft + el.clientWidth,
      bottom: el.scrollTop + el.clientHeight,
    });
  }
}
