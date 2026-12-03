import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

export interface FilterOption {
  value: string;
  label: string;
}

/**
 * A compact multi-select filter: a button summarising the selection (e.g.
 * "Assignee: All", "Iteration: Sprint 188 +1") that opens a popup of
 * checkboxes. Nothing ticked means no filter (everything shows). The parent
 * owns the selection: this only reports toggles and "show all".
 */
@Component({
  selector: 'app-multi-select-filter',
  standalone: true,
  template: `
    <button
      #trigger
      type="button"
      class="trigger"
      [class.active]="selected() !== null"
      aria-haspopup="true"
      [attr.aria-expanded]="open()"
      [title]="hint()"
      (click)="open.set(!open())"
    >
      <span class="name">{{ label() }}:</span>
      <span class="summary">{{ summary() }}</span>
      <span class="caret" aria-hidden="true">▾</span>
    </button>
    @if (open()) {
      <div class="popup" role="group" [attr.aria-label]="label() + ' filter'">
        @if (hint()) {
          <p class="hint">{{ hint() }}</p>
        }
        <div class="options">
          @for (option of options(); track option.value) {
            <label class="option">
              <input
                type="checkbox"
                [checked]="selected()?.has(option.value) ?? false"
                (change)="toggled.emit(option.value)"
              />
              {{ option.label }}
            </label>
          } @empty {
            <p class="hint">Nothing to filter by.</p>
          }
        </div>
        <button
          type="button"
          class="show-all"
          [disabled]="selected() === null"
          (click)="cleared.emit()"
        >
          Show all
        </button>
      </div>
    }
  `,
  styles: [
    `
      :host {
        position: relative;
        display: inline-block;
        font-size: 12px;
      }
      .trigger {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        max-width: 280px;
        padding: 3px 10px;
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 12px;
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
      }
      .trigger.active {
        background: #3a5a8f;
      }
      .name {
        opacity: 0.75;
      }
      .summary {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .caret {
        opacity: 0.75;
      }
      .popup {
        position: absolute;
        top: calc(100% + 4px);
        left: 0;
        z-index: 100;
        min-width: 220px;
        padding: 8px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        border-radius: 6px;
        background: #161c27;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5);
      }
      .hint {
        margin: 0 0 6px;
        max-width: 260px;
        opacity: 0.7;
      }
      .options {
        max-height: 320px;
        overflow-y: auto;
      }
      .option {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 3px 4px;
        white-space: nowrap;
        cursor: pointer;
      }
      .option:hover {
        background: rgba(255, 255, 255, 0.06);
      }
      .show-all {
        margin-top: 6px;
      }
    `,
  ],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeAndRefocus()',
    '(focusout)': 'onFocusOut($event)',
  },
})
export class MultiSelectFilterComponent {
  /** What's being filtered, e.g. "Assignee". */
  readonly label = input.required<string>();
  readonly options = input.required<readonly FilterOption[]>();
  /** The ticked values; null when nothing is ticked (no filter). */
  readonly selected = input.required<ReadonlySet<string> | null>();
  /** How the filter applies, shown at the top of the popup and as the button's tooltip. */
  readonly hint = input('');

  readonly toggled = output<string>();
  readonly cleared = output<void>();

  readonly open = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  /** "All", the one ticked option, or the first plus how many more. */
  readonly summary = computed(() => {
    const selected = this.selected();
    if (selected === null) {
      return 'All';
    }
    const labels = this.options()
      .filter((option) => selected.has(option.value))
      .map((option) => option.label);
    if (labels.length === 0) {
      return `${selected.size} selected`;
    }
    return labels.length === 1 ? labels[0] : `${labels[0]} +${labels.length - 1}`;
  });

  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  /** Keyboard users tabbing away close it; clicks elsewhere are handled by onDocumentClick. */
  onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !this.host.nativeElement.contains(next)) {
      this.open.set(false);
    }
  }

  closeAndRefocus(): void {
    if (this.open()) {
      this.open.set(false);
      this.trigger().nativeElement.focus();
    }
  }
}
