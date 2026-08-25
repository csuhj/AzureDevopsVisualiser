import { Component, computed, inject } from '@angular/core';
import { WorkItemHistoryService } from '../../core/data/work-item-history.service';
import { formatDuration } from '../duration-format.util';
import { TimelineEngineService } from '../engine/timeline-engine.service';
import { cellX, cellY, dimensionsFor, laneWidthPx, laneX } from '../layout-constants';
import { WorkItemBoxComponent } from './work-item-box.component';

interface BoardCell {
  itemId: number;
  x: number;
  y: number;
  title: string;
  assignedTo: string;
  durationLabel: string;
  justChanged: boolean;
}

@Component({
  selector: 'app-swimlane-board',
  standalone: true,
  imports: [WorkItemBoxComponent],
  template: `
    <div class="board-viewport">
      <div class="board" [style.width.px]="boardWidth()">
        @for (lane of lanes(); track lane.state; let i = $index) {
          <div
            class="lane-header"
            [class.compact]="compact()"
            [style.left.px]="laneXFor(i)"
            [style.width.px]="laneWidthPxValue()"
            [style.height.px]="dims().laneHeaderHeight"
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
          />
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

    const result: BoardCell[] = [];
    for (const [laneState, cells] of layout) {
      const index = laneIdx.get(laneState) ?? 0;
      for (const cell of cells) {
        const itemSnapshot = snapshot.get(cell.itemId);
        result.push({
          itemId: cell.itemId,
          x: cellX(index, cell.col, columns, dims),
          y: cellY(cell.row, dims),
          title: titleById.get(cell.itemId) ?? '',
          assignedTo: itemSnapshot?.assignedTo ?? '',
          durationLabel: formatDuration(position - (itemSnapshot?.sinceMs ?? position)),
          justChanged: changed.has(cell.itemId),
        });
      }
    }
    return result;
  });
}
