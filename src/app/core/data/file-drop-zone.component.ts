import { Component, computed, inject, signal } from '@angular/core';
import { loadCsvProjectLink, saveCsvProjectLink } from './azure-devops/azure-devops-settings';
import { projectBaseUrl, workItemUrlPrefix } from './azure-devops/azure-devops-revisions.util';
import { DroppedFileWorkItemDataSource } from './dropped-file-work-item-data-source';
import { WorkItemHistoryService } from './work-item-history.service';

/**
 * Entry point for the file-based data source: the user drags a work item
 * history CSV export onto this zone (or clicks to browse for one) instead of
 * the app bundling one. Shown, alongside the Azure DevOps connection form,
 * whenever no data is loaded yet. An optional project link lets the cards
 * link back to their work items in Azure DevOps.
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

    <label class="link-field">
      Azure DevOps project link (optional)
      <input
        type="text"
        [value]="projectLink()"
        (input)="onProjectLinkInput($event)"
        placeholder="e.g. https://dev.azure.com/my-org/My Project"
        spellcheck="false"
      />
      <span class="link-hint">
        Paste any link from the project (a work item, a board…) so cards link to their work items.
      </span>
    </label>
    @if (linkPrefix().error; as error) {
      <p class="error link-error">{{ error }} Cards won't be linked.</p>
    }
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: 12px;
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
      .link-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 13px;
      }
      .link-field input {
        box-sizing: border-box;
        width: 100%;
        padding: 6px 8px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.06);
        color: inherit;
        font: inherit;
      }
      .link-hint {
        font-size: 12px;
        opacity: 0.7;
      }
      .link-error {
        margin: 0;
        font-size: 12px;
      }
    `,
  ],
})
export class FileDropZoneComponent {
  private readonly dataSource = inject(DroppedFileWorkItemDataSource);
  readonly history = inject(WorkItemHistoryService);
  readonly isDragging = signal(false);
  readonly isActiveSource = computed(() => this.history.activeSource() === this.dataSource);
  readonly projectLink = signal(loadCsvProjectLink());
  /** The link prefix for the typed project link: null (no links) when it's empty or invalid. */
  readonly linkPrefix = computed<{ prefix: string | null; error: string | null }>(() => {
    try {
      const base = projectBaseUrl(this.projectLink());
      return { prefix: base ? workItemUrlPrefix(base) : null, error: null };
    } catch (error) {
      return { prefix: null, error: error instanceof Error ? error.message : String(error) };
    }
  });

  onProjectLinkInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.projectLink.set(value);
    saveCsvProjectLink(value);
  }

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
    this.dataSource.provideFileText(text, {
      fileName: file.name,
      workItemUrlPrefix: this.linkPrefix().prefix,
    });
    await this.history.load(this.dataSource);
  }
}
