import { Component, computed, inject, signal } from '@angular/core';
import { DroppedFileWorkItemDataSource } from './dropped-file-work-item-data-source';
import { WorkItemHistoryService } from './work-item-history.service';

/**
 * Entry point for the file-based data source: the user drags a work item
 * history CSV export onto this zone (or clicks to browse for one) instead of
 * the app bundling one. Shown, alongside the Azure DevOps connection form,
 * whenever no data is loaded yet.
 */
@Component({
  selector: 'app-file-drop-zone',
  standalone: true,
  template: `
    <div
      class="drop-zone"
      [class.dragging]="isDragging()"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
      (click)="fileInputEl.click()"
      (keydown.enter)="fileInputEl.click()"
      (keydown.space)="$event.preventDefault(); fileInputEl.click()"
      role="button"
      tabindex="0"
    >
      <input
        #fileInputEl
        type="file"
        accept=".csv,text/csv"
        hidden
        (change)="onFileInputChange($event)"
      />
      @if (isActiveSource() && history.isLoading()) {
        <p class="hint">Parsing file…</p>
      } @else {
        <p class="hint">Drag & drop an Azure DevOps work item history CSV export here</p>
        <p class="subhint">or click to browse for a file</p>
      }
      @if (isActiveSource() && history.loadError()) {
        <p class="error">{{ history.loadError() }}</p>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: flex;
      }
      .drop-zone {
        width: 100%;
        box-sizing: border-box;
        border: 2px dashed rgba(255, 255, 255, 0.3);
        border-radius: 12px;
        padding: 48px 24px;
        text-align: center;
        cursor: pointer;
        transition:
          border-color 0.15s,
          background-color 0.15s;
      }
      .drop-zone.dragging {
        border-color: #6fa8ff;
        background-color: rgba(111, 168, 255, 0.08);
      }
      .hint {
        font-size: 16px;
        margin: 0 0 8px;
      }
      .subhint {
        opacity: 0.7;
        margin: 0;
      }
      .error {
        color: #ff8080;
        margin-top: 16px;
        white-space: pre-wrap;
      }
    `,
  ],
})
export class FileDropZoneComponent {
  private readonly dataSource = inject(DroppedFileWorkItemDataSource);
  readonly history = inject(WorkItemHistoryService);
  readonly isDragging = signal(false);
  readonly isActiveSource = computed(() => this.history.activeSource() === this.dataSource);

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.loadFile(file);
    }
  }

  onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      this.loadFile(file);
    }
  }

  private async loadFile(file: File): Promise<void> {
    const text = await file.text();
    this.dataSource.provideFileText(text);
    await this.history.load(this.dataSource);
  }
}
