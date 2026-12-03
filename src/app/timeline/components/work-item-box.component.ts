import { Component, computed, input, output } from '@angular/core';
import { dimensionsFor } from '../layout-constants';

@Component({
  selector: 'app-work-item-box',
  standalone: true,
  template: `
    @if (!compact()) {
      <div class="title">
        @if (url(); as href) {
          <a [href]="href" target="_blank" rel="noopener noreferrer">{{ title() }}</a>
        } @else {
          {{ title() }}
        }
      </div>
      <div class="meta">#{{ workItemId() }} · {{ assignedTo() }}</div>
      <div class="duration">({{ durationLabel() }})</div>
    }
  `,
  styles: [
    `
      :host {
        position: absolute;
        display: block;
        box-sizing: border-box;
        padding: 4px 6px;
        border-radius: 4px;
        background: var(--box-bg, #2f3b52);
        color: var(--box-fg, #e8ecf3);
        border: 1px solid rgba(255, 255, 255, 0.12);
        font-size: 11px;
        line-height: 1.3;
        overflow: hidden;
        transition: transform 350ms cubic-bezier(0.4, 0, 0.2, 1);
        will-change: transform;
      }
      :host.compact {
        padding: 0;
        border-radius: 2px;
      }
      :host.no-transition {
        transition: none;
      }
      :host.just-changed {
        box-shadow: 0 0 0 2px #6fb1ff;
      }
      :host.compact.just-changed {
        box-shadow: 0 0 0 1px #6fb1ff;
      }
      :host.compact.linked {
        cursor: pointer;
      }
      .title {
        font-weight: 600;
        white-space: nowrap;
        text-overflow: ellipsis;
        overflow: hidden;
      }
      .title a {
        color: inherit;
        text-decoration: none;
      }
      .title a:hover,
      .title a:focus-visible {
        text-decoration: underline;
      }
      .meta {
        opacity: 0.75;
        white-space: nowrap;
        text-overflow: ellipsis;
        overflow: hidden;
      }
      .duration {
        opacity: 0.6;
        font-size: 10px;
        white-space: nowrap;
        text-overflow: ellipsis;
        overflow: hidden;
      }
    `,
  ],
  host: {
    '[style.transform]': 'transform()',
    '[style.width.px]': 'dims().boxWidth',
    '[style.height.px]': 'dims().boxHeight',
    '[class.just-changed]': 'justChanged()',
    '[class.no-transition]': 'suppressTransition()',
    '[class.compact]': 'compact()',
    '(mouseenter)': 'hoverChange.emit(true)',
    '(mouseleave)': 'hoverChange.emit(false)',
    '[class.linked]': '!!url()',
    '(dblclick)': 'onDoubleClick()',
  },
})
export class WorkItemBoxComponent {
  readonly x = input.required<number>();
  readonly y = input.required<number>();
  readonly workItemId = input.required<number>();
  readonly title = input('');
  readonly assignedTo = input('');
  readonly durationLabel = input('');
  readonly justChanged = input(false);
  readonly suppressTransition = input(false);
  readonly compact = input(false);
  /**
   * The work item's Azure DevOps page, if known. Normal cards link it from
   * the title; compact squares (too small for a link) open it on double-click.
   */
  readonly url = input<string | null>(null);

  /** Pointer entered (true) or left (false) the box; the board shows the item's tooltip meanwhile. */
  readonly hoverChange = output<boolean>();

  readonly dims = computed(() => dimensionsFor(this.compact()));
  readonly transform = computed(() => `translate3d(${this.x()}px, ${this.y()}px, 0)`);

  onDoubleClick(): void {
    const href = this.url();
    // Normal cards have the title link instead; opening here too would give two tabs.
    if (this.compact() && href) {
      window.open(href, '_blank', 'noopener,noreferrer');
    }
  }
}
